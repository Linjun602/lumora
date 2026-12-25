-- Fixes found in the full test of 2026-12-25. Run once after all other files. Safe to re-run; deletes no data.
-- The same function versions are also in coins.sql, payouts.sql and schema.sql, so running those again does not bring the old ones back.

------------------------------------------------------------------ order emails: when each one was sent (set by the shop function only)
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'mailed_at') then
    alter table public.orders add column mailed_at timestamptz, add column owner_mailed_at timestamptz;
    update public.orders set mailed_at = paid_at, owner_mailed_at = paid_at where paid_at is not null;   -- earlier orders were mailed already
  end if;
end $$;

------------------------------------------------------------------ spending coins: check and booking in one step, one at a time per person
-- 0: not enough coins, nothing was booked
create or replace function public.spend_coins(p_user uuid, p_order uuid, p_amount integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare av integer;
begin
  if p_amount is null or p_amount <= 0 then return 0; end if;
  perform pg_advisory_xact_lock(hashtext('payout:' || p_user::text));                 -- the same lock as request_payout
  select b.available into av from public.coin_balance(p_user) b;
  if coalesce(av, 0) < p_amount then return 0; end if;
  update public.orders set coins = p_amount, total = subtotal + shipping - p_amount
   where id = p_order and user_id = p_user and status = 'pending' and coins = 0;
  if not found then return 0; end if;
  insert into public.coins (user_id, amount, kind, order_id, available_at, note)
  values (p_user, -p_amount, 'spend', p_order, now(), 'checkout');
  return p_amount;
end $$;
revoke execute on function public.spend_coins(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.spend_coins(uuid, uuid, integer) to service_role;

------------------------------------------------------------------ designer shares: summed per design, and a broken design reference can't block a paid order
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

------------------------------------------------------------------ payouts
-- cash-out limit: design coins that are available now and not paid out yet, capped by the balance. Payouts use up the oldest design coins
-- that were valid at that time, so an old payout does not count against coins earned after it.
create or replace function public.coin_cashable(p_user uuid) returns integer
language plpgsql stable security definer set search_path = '' as $$
declare r record; lots integer[] := '{}'; ex timestamptz[] := '{}'; need integer; i integer; take integer; n integer := 0; debt integer := 0;
begin
  for r in select c.amount, case when c.amount > 0 then c.available_at else c.created_at end as at, c.expires_at
             from public.coins c
            where c.user_id = p_user and ((c.kind = 'design' and c.available_at <= now()) or c.kind = 'payout')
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
      debt := debt + need;      -- paid out, but the sale was refunded later: comes off the next earnings
    end if;
  end loop;
  for i in 1 .. coalesce(array_length(lots, 1), 0) loop
    if ex[i] is null or ex[i] > now() then n := n + lots[i]; end if;
  end loop;
  return greatest(0, least(n - debt, (select b.available from public.coin_balance(p_user) b)));
end $$;
revoke execute on function public.coin_cashable(uuid) from public, anon, authenticated;

drop function if exists public.my_coins();
create function public.my_coins(out available integer, out pending integer, out cashable integer, out open_payout integer, out held integer)
language sql stable security definer set search_path = '' as $$
  select b.available, b.pending, public.coin_cashable(auth.uid()),
         (select p.amount from public.payouts p where p.user_id = auth.uid() and p.status = 'requested' limit 1),
         -- reserved by a payment page that was left open: the shop frees them at the next checkout
         (select coalesce(sum(o.coins), 0)::integer from public.orders o where o.user_id = auth.uid() and o.status = 'pending' and o.coins > 0)
    from public.coin_balance(auth.uid()) b
$$;
revoke execute on function public.my_coins() from public, anon;
grant execute on function public.my_coins() to authenticated;

------------------------------------------------------------------ photos: a file that a design or review points to can't be exchanged under the same name after it was checked
create or replace function public.photo_used(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.designs where photo_path = p_name)
      or exists (select 1 from public.reviews where p_name = any (photos))
$$;
revoke execute on function public.photo_used(text) from public, anon;
grant execute on function public.photo_used(text) to authenticated;
drop policy if exists "replace own photos" on storage.objects;                          -- the shop always uploads under a new name
drop policy if exists "upload own photos" on storage.objects;
create policy "upload own photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text and public.can_post() and not public.photo_used(name));

create or replace function public.designs_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.beads is distinct from old.beads then
    new.canon := public.bead_canon(new.beads);
    if exists (select 1 from public.official o where o.canon = new.canon) then
      raise exception 'same as an official design' using errcode = '23505';
    end if;
  end if;
  if tg_op = 'UPDATE' and new.photo_path is distinct from old.photo_path then
    if new.photo_path is not null and new.photo_path !~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]+$' then raise exception 'bad photo path'; end if;   -- "x.jpg?1" would show a file that photo_used does not know
    new.photo_status := case when new.photo_path is null then null else 'pending' end;
  end if;
  return new;
end $$;

------------------------------------------------------------------ one account can't flood the community
create or replace function public.designs_cap() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('designs:' || new.author::text));
  if (select count(*) from public.designs where author = new.author and created_at > now() - interval '24 hours') >= 30 then
    raise exception 'too many designs today';
  end if;
  return new;
end $$;
revoke execute on function public.designs_cap() from public, anon, authenticated;
drop trigger if exists designs_cap on public.designs;
create trigger designs_cap before insert on public.designs for each row execute function public.designs_cap();

create or replace function public.likes_cap() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.designs where id::text = new.design_id)
     and not exists (select 1 from public.official where id = new.design_id) then raise exception 'no such design'; end if;
  return new;
end $$;
revoke execute on function public.likes_cap() from public, anon, authenticated;
drop trigger if exists likes_cap on public.likes;
create trigger likes_cap before insert on public.likes for each row execute function public.likes_cap();

revoke execute on function public.bead_canon(text[]) from anon, authenticated;          -- only used inside the database

notify pgrst, 'reload schema';
