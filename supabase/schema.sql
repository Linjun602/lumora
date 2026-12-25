-- Lumora phase 1: accounts, shared community, photo review, reports, contact messages.
-- Run once in the Supabase SQL editor (Dashboard → SQL Editor → New query → paste → Run).
-- After running this file again, run fixes-2026-12-25.sql again too (it tightens the photo rules at the end of this file).
-- Safe to re-run: everything is created with "if not exists" / "or replace" where Postgres allows it.

------------------------------------------------------------------ profiles
create table if not exists public.profiles (
  id          uuid primary key references auth.users on delete cascade,
  name        text not null default '' check (char_length(name) <= 30),
  role        text not null default 'user' check (role in ('user','admin')),
  banned      boolean not null default false,
  created_at  timestamptz not null default now()
);
alter table public.profiles enable row level security;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
$$;
create or replace function public.can_post() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and not banned)
$$;

-- everyone may read display names; role/banned only through the admin functions
revoke all on public.profiles from anon, authenticated;
grant select (id, name) on public.profiles to anon, authenticated;
grant update (name) on public.profiles to authenticated;
drop policy if exists "names are public" on public.profiles;
create policy "names are public" on public.profiles for select using (true);
drop policy if exists "edit own name" on public.profiles;
create policy "edit own name" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

------------------------------------------------------------------ canonical form of a bracelet
-- A bracelet is a ring: rotations and the mirrored order are the same design, and so is the same
-- repeating unit at another length. Mirrors canon()/unitOf() in index.html.
create or replace function public.bead_canon(s text[]) returns text
language plpgsql immutable as $$
declare n int := cardinality(s); m int; p int; i int; ok boolean;
        u text[]; a text[]; d int; k text; best text;
begin
  u := s;
  for p in 1 .. n / 2 loop
    continue when n % p <> 0;
    ok := true;
    for i in 1 .. n loop
      if s[i] <> s[((i - 1 + p) % n) + 1] then ok := false; exit; end if;
    end loop;
    if ok then u := s[1:p]; exit; end if;
  end loop;
  m := cardinality(u);
  for d in 0 .. 1 loop
    if d = 0 then a := u;
    else select array_agg(u[j] order by j desc) into a from generate_subscripts(u, 1) as j;
    end if;
    for i in 1 .. m loop
      k := array_to_string(a[i:m] || a[1:i-1], ',');
      if best is null or k collate "C" < best collate "C" then best := k; end if;
    end loop;
  end loop;
  return best;
end $$;

------------------------------------------------------------------ official designs (only to block exact copies)
create table if not exists public.official (
  id     text primary key,
  beads  text[] not null,
  canon  text generated always as (public.bead_canon(beads)) stored unique
);
alter table public.official enable row level security;
revoke all on public.official from anon, authenticated;

------------------------------------------------------------------ designs
create table if not exists public.designs (
  id            uuid primary key default gen_random_uuid(),
  author        uuid not null default auth.uid() references public.profiles on delete cascade,
  name          text not null check (char_length(name) between 1 and 20),
  story         text not null default '' check (char_length(story) <= 1000),
  beads         text[] not null check (cardinality(beads) between 8 and 120),
  canon         text not null unique,
  from_id       text check (from_id is null or char_length(from_id) <= 40),
  status        text not null default 'draft' check (status in ('draft','cert','hidden')),
  photo_path    text,
  photo_status  text check (photo_status in ('pending','ok','rejected')),
  created_at    timestamptz not null default now()
);
create index if not exists designs_author on public.designs (author);
alter table public.designs enable row level security;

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
drop trigger if exists designs_guard on public.designs;
create trigger designs_guard before insert or update on public.designs
  for each row execute function public.designs_guard();

revoke all on public.designs from anon, authenticated;
grant select on public.designs to anon, authenticated;
grant insert (name, story, beads, from_id) on public.designs to authenticated;
grant update (name, story, photo_path) on public.designs to authenticated;
grant delete on public.designs to authenticated;

drop policy if exists "read public designs" on public.designs;
create policy "read public designs" on public.designs for select
  using (status <> 'hidden' or author = auth.uid() or public.is_admin());
drop policy if exists "publish own" on public.designs;
create policy "publish own" on public.designs for insert
  with check (author = auth.uid() and public.can_post());
drop policy if exists "edit own" on public.designs;
create policy "edit own" on public.designs for update
  using (author = auth.uid()) with check (author = auth.uid() and public.can_post());
drop policy if exists "delete own" on public.designs;
create policy "delete own" on public.designs for delete using (author = auth.uid());

------------------------------------------------------------------ likes (design_id is text so official ids like 'o3' work too)
create table if not exists public.likes (
  design_id   text not null check (char_length(design_id) <= 40),
  user_id     uuid not null default auth.uid() references public.profiles on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (design_id, user_id)
);
alter table public.likes enable row level security;
revoke all on public.likes from anon, authenticated;
grant select, delete on public.likes to authenticated;
grant insert (design_id) on public.likes to authenticated;
drop policy if exists "own likes" on public.likes;
create policy "own likes" on public.likes for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.like_counts() returns table (design_id text, n bigint)
language sql stable security definer set search_path = '' as $$
  select l.design_id, count(*) from public.likes l group by l.design_id
$$;
grant execute on function public.like_counts() to anon, authenticated;

------------------------------------------------------------------ reports
create table if not exists public.reports (
  id          bigint generated always as identity primary key,
  design_id   uuid not null references public.designs on delete cascade,
  reporter    uuid not null default auth.uid() references public.profiles on delete cascade,
  reason      smallint not null check (reason between 0 and 9),
  note        text not null default '' check (char_length(note) <= 200),
  status      text not null default 'open' check (status in ('open','dismissed','actioned')),
  created_at  timestamptz not null default now(),
  unique (design_id, reporter)
);
alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;
grant select on public.reports to authenticated;
grant insert (design_id, reason, note) on public.reports to authenticated;
drop policy if exists "file report" on public.reports;
create policy "file report" on public.reports for insert
  with check (reporter = auth.uid() and public.can_post());
drop policy if exists "see own reports" on public.reports;
create policy "see own reports" on public.reports for select
  using (reporter = auth.uid() or public.is_admin());

------------------------------------------------------------------ contact form (anyone may write, only admins read)
create table if not exists public.messages (
  id          bigint generated always as identity primary key,
  name        text not null default '' check (char_length(name) <= 80),
  email       text not null check (char_length(email) between 3 and 200 and email like '%@%'),
  body        text not null check (char_length(body) between 1 and 4000),
  lang        text not null default '' check (char_length(lang) <= 5),
  done        boolean not null default false,
  created_at  timestamptz not null default now()
);
alter table public.messages enable row level security;
revoke all on public.messages from anon, authenticated;
grant insert (name, email, body, lang) on public.messages to anon, authenticated;
grant select on public.messages to authenticated;
drop policy if exists "anyone can write" on public.messages;
create policy "anyone can write" on public.messages for insert with check (true);
drop policy if exists "admins read" on public.messages;
create policy "admins read" on public.messages for select using (public.is_admin());

------------------------------------------------------------------ admin actions
create or replace function public.admin_design(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if p_status not in ('draft','cert','hidden') then raise exception 'bad status'; end if;
  update public.designs set status = p_status where id = p_id;
end $$;

create or replace function public.admin_photo(p_id uuid, p_ok boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  update public.designs
     set photo_status = case when p_ok then 'ok' else 'rejected' end,
         status = case when p_ok and status = 'draft' then 'cert' else status end
   where id = p_id and photo_path is not null;
end $$;

create or replace function public.admin_report(p_id bigint, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if p_status not in ('open','dismissed','actioned') then raise exception 'bad status'; end if;
  update public.reports set status = p_status where id = p_id;
end $$;

create or replace function public.admin_ban(p_user uuid, p_banned boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  update public.profiles set banned = p_banned where id = p_user and role <> 'admin';
  if p_banned then update public.designs set status = 'hidden' where author = p_user; end if;
end $$;

create or replace function public.admin_message(p_id bigint, p_done boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  update public.messages set done = p_done where id = p_id;
end $$;

-- the admin page needs to see author status next to designs and reports
create or replace function public.admin_users() returns table (id uuid, name text, role text, banned boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query select p.id, p.name, p.role, p.banned, p.created_at from public.profiles p order by p.created_at desc;
end $$;

------------------------------------------------------------------ "delete my account" (GDPR art. 17). The page removes the photos through the Storage API first;
-- designs, likes and reports go with the profile (on delete cascade).
create or replace function public.delete_me() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from auth.users where id = auth.uid();
end $$;

revoke execute on function public.handle_new_user(), public.is_admin(), public.can_post(), public.bead_canon(text[]), public.designs_guard(),
  public.like_counts(), public.delete_me(), public.admin_design(uuid,text), public.admin_photo(uuid,boolean), public.admin_report(bigint,text),
  public.admin_ban(uuid,boolean), public.admin_message(bigint,boolean), public.admin_users() from public, anon;
grant execute on function public.like_counts() to anon, authenticated;
grant execute on function public.delete_me(), public.admin_design(uuid,text), public.admin_photo(uuid,boolean),
  public.admin_report(bigint,text), public.admin_ban(uuid,boolean), public.admin_message(bigint,boolean),
  public.admin_users() to authenticated;
grant execute on function public.is_admin(), public.can_post() to anon, authenticated;

------------------------------------------------------------------ photo storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 1048576, array['image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg'];

drop policy if exists "see own photos" on storage.objects;
create policy "see own photos" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "upload own photos" on storage.objects;
create policy "upload own photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text and public.can_post());
drop policy if exists "replace own photos" on storage.objects;
create policy "replace own photos" on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "delete own photos" on storage.objects;
create policy "delete own photos" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);

------------------------------------------------------------------ official designs (copies of these can't be published)
insert into public.official (id, beads) values
  ('o0', '{lv8,wq8,lv8,sp4s,am8,sp4s,lv8,wq8,lv8,sp4s,am8,sp4s,lv8,wq8,lv8,sp4s,am8,sp4s,lv8,wq8,lv8,sp4s,am8,sp4s}'),
  ('o1', '{pq8,ms8,pq8,sp4g,pl8,sp4g,pq8,ms8,pq8,sp4g,pl8,sp4g,pq8,ms8,pq8,sp4g,pl8,sp4g,pq8,ms8,pq8,sp4g,pl8,sp4g}'),
  ('o2', '{ob10,ob10,sp4g,lb8,sp4g,ob10,ob10,sp4g,lb8,sp4g,ob10,ob10,sp4g,lb8,sp4g,ob10,ob10,sp4g,lb8,sp4g,ob10,ob10}'),
  ('o3', '{gr8,ct8,sp4g,sm8,sp4g,ct8,gr8,ct8,sp4g,sm8,sp4g,ct8,gr8,ct8,sp4g,sm8,sp4g,ct8,gr8,ct8,sp4g,sm8,sp4g,ct8}'),
  ('o4', '{aq8,wq8,aq8,sp4s,lp8,sp4s,aq8,wq8,aq8,sp4s,lp8,sp4s,aq8,wq8,aq8,sp4s,lp8,sp4s,aq8,wq8,aq8,sp4s,lp8,sp4s}'),
  ('o5', '{sd8,sd8,ag8,sp4g,sd8,sd8,ag8,sp4g,sd8,sd8,ag8,sp4g,sd8,sd8,ag8,sp4g,sd8,sd8,ag8,sp4g,sd8,sd8,ag8}'),
  ('o6', '{sb8,pq8,sp4s,sb8,pq8,sp4s,sb8,pq8,sp4s,sb8,pq8,sp4s,pd2,sb8,pq8,sp4s,sb8,pq8,sp4s,sb8,pq8,sp4s,sb8,pq8,sp4s}'),
  ('o7', '{nu1,wq8,sp4s,wq8,nu2,wq8,sp4s,wq8,nu1,wq8,sp4s,wq8,nu2,wq8,sp4s,wq8,nu1,wq8,sp4s,wq8}')
on conflict (id) do update set beads = excluded.beads;