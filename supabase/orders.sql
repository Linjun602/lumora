-- OMGem! phase 2: real orders paid through Stripe Checkout.
-- Run once in the Supabase SQL editor after schema.sql. Safe to re-run.
-- Orders are only ever written by the "shop" Edge Function (service role) and by the functions below;
-- shoppers can read their own paid orders, admins can read all of them.

create table if not exists public.orders (
  id              uuid primary key default gen_random_uuid(),
  seq             bigint generated always as identity unique,
  no              text generated always as ('OM' || (100000 + seq)::text) stored,
  user_id         uuid references auth.users on delete set null,      -- kept for tax records when an account is deleted
  status          text not null default 'pending'
                  check (status in ('pending','paid','shipped','delivered','cancelled','refunded')),
  lang            text not null default 'de' check (char_length(lang) <= 5),
  items           jsonb not null,                                      -- [{n, s:[bead ids], q, ref, unit}] unit in euro cents
  subtotal        integer not null check (subtotal >= 0),              -- euro cents
  shipping        integer not null check (shipping >= 0),
  total           integer not null check (total >= 0),
  email           text,
  name            text,
  phone           text,
  address         jsonb,                                               -- Stripe address: line1, line2, postal_code, city, state, country
  stripe_session  text unique,
  stripe_payment  text,
  carrier         text,
  tracking        text,
  note            text not null default '',
  created_at      timestamptz not null default now(),
  paid_at         timestamptz,
  shipped_at      timestamptz,
  delivered_at    timestamptz,
  refunded_at     timestamptz
);
create index if not exists orders_user on public.orders (user_id);
create index if not exists orders_status on public.orders (status, created_at desc);
create index if not exists orders_payment on public.orders (stripe_payment);
alter table public.orders enable row level security;

revoke all on public.orders from anon, authenticated;
grant select on public.orders to authenticated;
-- the shop function writes orders as service_role and checks admins through profiles; this project grants nothing by default
grant select, insert, update on public.orders to service_role;
grant usage, select on all sequences in schema public to service_role;
grant select on public.profiles to service_role;
drop policy if exists "own orders" on public.orders;
create policy "own orders" on public.orders for select
  using ((user_id = auth.uid() and status <> 'pending') or public.is_admin());

-- the shopper confirms receipt (starts the return window that coins wait for)
create or replace function public.order_received(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.orders set status = 'delivered', delivered_at = now()
   where id = p_id and user_id = auth.uid() and status = 'shipped';
end $$;

-- admin: change the status by hand (shipping with a tracking number goes through the shop function, which also emails)
create or replace function public.admin_order(p_id uuid, p_status text, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if p_status not in ('paid','shipped','delivered','cancelled') then raise exception 'bad status'; end if;
  update public.orders
     set status = p_status,
         delivered_at = case when p_status = 'delivered' then coalesce(delivered_at, now()) else delivered_at end,
         note = coalesce(p_note, note)
   where id = p_id and status <> 'pending';
end $$;

revoke execute on function public.order_received(uuid), public.admin_order(uuid,text,text) from public, anon;
grant execute on function public.order_received(uuid), public.admin_order(uuid,text,text) to authenticated;
