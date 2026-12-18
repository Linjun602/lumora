-- Private saved designs, synced across devices (run once in the Supabase SQL editor).
-- Each signed-in user sees, adds and deletes only their own rows; at most 300 per user.
create table if not exists public.saved (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles on delete cascade,
  k           int check (k between 1 and 100000),
  beads       jsonb not null check (jsonb_typeof(beads) = 'array' and jsonb_array_length(beads) between 1 and 200),
  created_at  timestamptz not null default now()
);
create index if not exists saved_user on public.saved (user_id, created_at desc);
alter table public.saved enable row level security;
revoke all on public.saved from anon, authenticated;
grant select, delete on public.saved to authenticated;
grant insert (k, beads, created_at) on public.saved to authenticated;
drop policy if exists "own saved" on public.saved;
create policy "own saved" on public.saved for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.saved_cap() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.saved where user_id = new.user_id) >= 300 then
    raise exception 'too many saved designs';
  end if;
  return new;
end $$;
drop trigger if exists saved_cap on public.saved;
create trigger saved_cap before insert on public.saved for each row execute function public.saved_cap();
