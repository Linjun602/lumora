-- OMGem! coin payouts (AGB §15): from 2,000 coins (20 €) a designer can ask for a payout after an identity check.
-- Run once after coins.sql in the Supabase SQL editor. Safe to re-run.
-- Only coins earned from design shares can be cashed out (not the welcome bonus). A request books the coins off at once
-- (coins row kind 'payout'); an admin pays by PayPal or bank transfer after checking the person's identity by email and
-- marks it paid, or rejects it, which gives the coins back.

alter table public.coins drop constraint if exists coins_kind_check;
alter table public.coins add constraint coins_kind_check check (kind in ('welcome','design','spend','adjust','payout'));

create table if not exists public.payouts (
  id          bigint generated always as identity primary key,
  user_id     uuid references public.profiles on delete set null,   -- kept for the books when an account is deleted
  email       text not null,
  amount      integer not null check (amount >= 2000),               -- coins = euro cents
  name        text not null check (char_length(name) between 2 and 120),
  method      text not null check (method in ('paypal','bank')),
  account     text not null check (char_length(account) between 5 and 80),  -- PayPal email or IBAN
  status      text not null default 'requested' check (status in ('requested','paid','rejected')),
  coin_id     bigint references public.coins on delete set null,
  note        text not null default '',
  created_at  timestamptz not null default now(),
  done_at     timestamptz
);
create index if not exists payouts_user on public.payouts (user_id);
alter table public.payouts enable row level security;
revoke all on public.payouts from anon, authenticated;
grant select on public.payouts to authenticated;
grant select, insert, update on public.payouts to service_role;
drop policy if exists "own payouts" on public.payouts;
create policy "own payouts" on public.payouts for select using (user_id = auth.uid() or public.is_admin());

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

create or replace function public.request_payout(p_amount integer, p_name text, p_method text, p_account text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); cid bigint; pid bigint;
begin
  if uid is null then raise exception 'not signed in'; end if;
  perform pg_advisory_xact_lock(hashtext('payout:' || uid::text));
  if exists (select 1 from public.payouts where user_id = uid and status = 'requested') then raise exception 'open request'; end if;
  if p_amount < 2000 or p_amount > public.coin_cashable(uid) then raise exception 'bad amount'; end if;
  insert into public.coins (user_id, amount, kind, available_at, note)
  values (uid, -p_amount, 'payout', now(), 'payout request') returning id into cid;
  insert into public.payouts (user_id, email, amount, name, method, account, coin_id)
  values (uid, coalesce(auth.jwt() ->> 'email', ''), p_amount, trim(p_name), p_method, trim(p_account), cid) returning id into pid;
  return pid;
end $$;
revoke execute on function public.request_payout(integer, text, text, text) from public, anon;
grant execute on function public.request_payout(integer, text, text, text) to authenticated;

create or replace function public.admin_payout(p_id bigint, p_status text, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare p record;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if p_status not in ('paid','rejected') then raise exception 'bad status'; end if;
  select * into p from public.payouts where id = p_id and status = 'requested' for update;
  if not found then raise exception 'not open'; end if;
  if p_status = 'rejected' and p.coin_id is not null then delete from public.coins where id = p.coin_id; end if;
  update public.payouts set status = p_status, done_at = now(), note = coalesce(p_note, note) where id = p_id;
end $$;
revoke execute on function public.admin_payout(bigint, text, text) from public, anon;
grant execute on function public.admin_payout(bigint, text, text) to authenticated;
