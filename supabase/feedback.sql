-- Feedback form: the contact messages table also takes feedback. Changes no existing messages. Safe to re-run.
alter table public.messages alter column email drop not null;            -- feedback may be sent without an email address
alter table public.messages add column if not exists kind text not null default 'contact' check (kind in ('contact','problem','idea','praise','other'));
alter table public.messages add column if not exists info text not null default '' check (char_length(info) <= 400);
grant insert (kind, info) on public.messages to anon, authenticated;

-- anyone may write, so a flood is stopped: at most 40 messages in 10 minutes for the whole site
create or replace function public.messages_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.messages where created_at > now() - interval '10 minutes') >= 40 then raise exception 'too many messages'; end if;
  return new;
end $$;
revoke execute on function public.messages_guard() from public, anon, authenticated;
drop trigger if exists messages_guard on public.messages;
create trigger messages_guard before insert on public.messages for each row execute function public.messages_guard();
-- when the shop was told about a message by email (set by the shop function only)
alter table public.messages add column if not exists mailed_at timestamptz;
grant select, update (mailed_at) on public.messages to service_role;
notify pgrst, 'reload schema';
