-- OMGem! crystal coins (晶币): 1 coin = 1 euro cent. Run once after orders.sql in the Supabase SQL editor. Safe to re-run.
--
-- Rules (AGB §15):
--   * welcome: the first paid order of an account earns 300 coins (3 €), usable from the next order on
--   * design: when someone buys a verified ('cert') design, its author gets 5 % of the bead price they paid in cash
--     (no gift box, no shipping, no coins), pending until the order is received + 30 days; at most 5,000 coins per design per month;
--     buying your own design earns nothing
--   * coins expire 12 months after they become available; spending uses the oldest coins first
--   * spend: the shop function books a negative row when a checkout uses coins; a cancelled or refunded order gives them back
--     and takes back the coins that order earned
-- Coins are written only by the shop function (service role) and by the trigger below; users can read their own rows.

alter table public.orders add column if not exists coins integer not null default 0 check (coins >= 0);

create table if not exists public.coins (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references public.profiles on delete cascade,
  amount        integer not null check (amount <> 0),
  kind          text not null check (kind in ('welcome','design','spend','adjust')),
  order_id      uuid references public.orders on delete set null,
  design_id     uuid,
  available_at  timestamptz,                -- null: waiting for the order to be received
  expires_at    timestamptz,
  note          text not null default '',
  created_at    timestamptz not null default now()
);
create index if not exists coins_user on public.coins (user_id);
create index if not exists coins_order on public.coins (order_id);
create unique index if not exists coins_once on public.coins (order_id, kind, coalesce(design_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where order_id is not null;
create unique index if not exists coins_one_welcome on public.coins (user_id) where kind = 'welcome';
alter table public.coins enable row level security;
revoke all on public.coins from anon, authenticated;
grant select on public.coins to authenticated;
grant select, insert, update, delete on public.coins to service_role;
grant usage, select on all sequences in schema public to service_role;
drop policy if exists "own coins" on public.coins;
create policy "own coins" on public.coins for select using (user_id = auth.uid() or public.is_admin());

-- balance: replay earnings (when they become available) and spends (when booked) in time order, oldest coins first, skipping expired ones
create or replace function public.coin_balance(p_user uuid, out available integer, out pending integer)
language plpgsql stable security definer set search_path = '' as $$
declare r record; lots integer[] := '{}'; ex timestamptz[] := '{}'; need integer; i integer; take integer;
begin
  select coalesce(sum(amount), 0) into pending from public.coins
   where user_id = p_user and amount > 0 and (available_at is null or available_at > now());
  for r in select c.amount, case when c.amount > 0 then c.available_at else c.created_at end as at, c.expires_at
             from public.coins c
            where c.user_id = p_user and (c.amount < 0 or c.available_at <= now())
            order by 2, c.id loop
    if r.amount > 0 then
      lots := lots || r.amount; ex := ex || r.expires_at;
    else
      need := -r.amount;
      for i in 1 .. coalesce(array_length(lots, 1), 0) loop
        exit when need = 0;
        if lots[i] > 0 and (ex[i] is null or ex[i] > r.at) then
          take := least(lots[i], need); lots[i] := lots[i] - take; need := need - take;
        end if;
      end loop;
    end if;
  end loop;
  available := 0;
  for i in 1 .. coalesce(array_length(lots, 1), 0) loop
    if ex[i] is null or ex[i] > now() then available := available + lots[i]; end if;
  end loop;
end $$;
revoke execute on function public.coin_balance(uuid) from public, anon, authenticated;
grant execute on function public.coin_balance(uuid) to service_role;

do $do$ begin
if to_regprocedure('public.my_coins()') is null then            -- payouts.sql replaces it with a longer one; keep that
execute $f$
create or replace function public.my_coins(out available integer, out pending integer)
language sql stable security definer set search_path = '' as $$
  select b.available, b.pending from public.coin_balance(auth.uid()) b
$$;
$f$;
end if; end $do$;
revoke execute on function public.my_coins() from public, anon;
grant execute on function public.my_coins() to authenticated;

-- order status changes drive the coins
create or replace function public.orders_coins() returns trigger
language plpgsql security definer set search_path = '' as $$
declare d record; earn integer; month_sum integer; share numeric;
begin
  if new.status = 'paid' and old.status = 'pending' then
    -- welcome bonus on the first paid order of an account
    if new.user_id is not null and exists (select 1 from public.profiles where id = new.user_id) then
      insert into public.coins (user_id, amount, kind, order_id, available_at, expires_at, note)
      values (new.user_id, 300, 'welcome', new.id, now(), now() + interval '12 months', 'first order')
      on conflict do nothing;
    end if;
    -- design shares, pending until received + 30 days
    share := case when new.subtotal > 0 then greatest(0, 1 - new.coins::numeric / new.subtotal) else 0 end;
    -- summed per design first: the same design on two lines (with and without gift box) earns for both
    for d in select g.id, g.author, sum(coalesce((e.it->>'beadPaid')::integer, 0)) as paid
               from jsonb_array_elements(new.items) as e(it)
               join public.designs g on g.id::text = e.it->>'ref' and g.status = 'cert'
              group by g.id, g.author loop
      continue when d.author is null or d.author = new.user_id;
      earn := floor(d.paid * share * 0.05);
      select coalesce(sum(amount), 0) into month_sum from public.coins
       where design_id = d.id and kind = 'design' and created_at >= date_trunc('month', now());
      earn := least(earn, 5000 - month_sum);
      if earn > 0 then
        insert into public.coins (user_id, amount, kind, order_id, design_id, note)
        values (d.author, earn, 'design', new.id, d.id, 'design sold')
        on conflict do nothing;
      end if;
    end loop;
  end if;

  if new.status = 'delivered' and old.status is distinct from 'delivered' then
    update public.coins
       set available_at = coalesce(new.delivered_at, now()) + interval '30 days',
           expires_at = coalesce(new.delivered_at, now()) + interval '30 days' + interval '12 months'
     where order_id = new.id and kind = 'design' and available_at is null;
  end if;

  if new.status in ('cancelled', 'refunded') and old.status is distinct from new.status then
    delete from public.coins where order_id = new.id and kind in ('welcome', 'design', 'spend');
  end if;
  return new;
end $$;
drop trigger if exists orders_coins on public.orders;
create trigger orders_coins after update of status on public.orders
  for each row when (old.status is distinct from new.status) execute function public.orders_coins();

-- orders nobody marks as received count as received 21 days after shipping (delivery takes 2-3 weeks)
create extension if not exists pg_cron;
select cron.unschedule('omg-auto-deliver') where exists (select 1 from cron.job where jobname = 'omg-auto-deliver');
select cron.schedule('omg-auto-deliver', '17 3 * * *',
  $$update public.orders set status = 'delivered', delivered_at = now()
     where status = 'shipped' and shipped_at < now() - interval '21 days'$$);
