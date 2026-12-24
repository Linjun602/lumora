-- Customer reviews: stars, text and up to 3 photos for a bracelet that was really bought and received.
-- Run once in the Supabase SQL editor after orders.sql. Safe to re-run; changes no existing data.
-- Written only through submit_review(); other visitors read only public_reviews(), which gives no order or account details.

create table if not exists public.reviews (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.orders on delete cascade,
  item        smallint not null check (item between 0 and 99),        -- position in orders.items
  user_id     uuid not null references public.profiles on delete cascade,
  design_id   uuid references public.designs on delete set null,
  own         boolean not null default false,                          -- the buyer designed it
  rating      smallint not null check (rating between 1 and 5),
  body        text not null default '' check (char_length(body) <= 1000),
  photos      text[] not null default '{}' check (cardinality(photos) <= 3),
  social      boolean not null default false,                          -- may also be shown on Instagram
  status      text not null default 'pending' check (status in ('pending','ok','rejected')),
  created_at  timestamptz not null default now(),
  unique (order_id, item)
);
create index if not exists reviews_status on public.reviews (status, created_at desc);
create index if not exists reviews_user on public.reviews (user_id);
create index if not exists reviews_design on public.reviews (design_id);
alter table public.reviews enable row level security;
revoke all on public.reviews from anon, authenticated;
grant select, delete on public.reviews to authenticated;
drop policy if exists "own reviews" on public.reviews;
create policy "own reviews" on public.reviews for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists "delete own review" on public.reviews;
create policy "delete own review" on public.reviews for delete using (user_id = auth.uid());

-- only the buyer, only after the parcel was received; sending again replaces the review and it is checked again.
-- Stars alone need no check. Text and photos do.
create or replace function public.submit_review(p_order uuid, p_item int, p_rating int, p_body text, p_photos text[], p_social boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); o record; ref text; d record; b text := btrim(coalesce(p_body, '')); ph text[] := coalesce(p_photos, '{}'); s text; x text;
begin
  if uid is null or not public.can_post() then raise exception 'not allowed'; end if;
  select items into o from public.orders where id = p_order and user_id = uid and status = 'delivered';
  if not found then raise exception 'no received order'; end if;
  if p_item is null or p_item < 0 or p_item >= jsonb_array_length(o.items) then raise exception 'bad item'; end if;
  foreach x in array ph loop
    if x is null or x !~ ('^' || uid::text || '/rv-[0-9a-z-]{1,60}\.jpg$') then raise exception 'bad photo'; end if;
  end loop;
  ref := o.items -> p_item ->> 'ref';
  if ref ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select id, author into d from public.designs where id = ref::uuid;
  else
    select null::uuid as id, null::uuid as author into d;
  end if;
  s := case when b = '' and cardinality(ph) = 0 then 'ok' else 'pending' end;
  insert into public.reviews as r (order_id, item, user_id, design_id, own, rating, body, photos, social, status)
  values (p_order, p_item, uid, d.id, coalesce(d.author = uid, false), p_rating, b, ph, coalesce(p_social, false), s)
  on conflict (order_id, item) do update
    set design_id = excluded.design_id, own = excluded.own, rating = excluded.rating, body = excluded.body,
        photos = excluded.photos, social = excluded.social, status = excluded.status, created_at = now()
    where r.user_id = uid;
  return s;
end $$;

create or replace function public.public_reviews()
returns table (id uuid, design_id uuid, own boolean, name text, rating smallint, body text, photos text[], created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.design_id, r.own, p.name, r.rating, r.body, r.photos, r.created_at
    from public.reviews r join public.profiles p on p.id = r.user_id
   where r.status = 'ok' order by r.created_at desc limit 500
$$;

create or replace function public.admin_review(p_id uuid, p_ok boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  update public.reviews set status = case when p_ok then 'ok' else 'rejected' end where id = p_id;
end $$;

revoke execute on function public.submit_review(uuid,int,int,text,text[],boolean), public.public_reviews(), public.admin_review(uuid,boolean) from public, anon;
grant execute on function public.submit_review(uuid,int,int,text,text[],boolean), public.admin_review(uuid,boolean) to authenticated;
grant execute on function public.public_reviews() to anon, authenticated;
notify pgrst, 'reload schema';
