-- Longer design stories: 120 -> 1000 characters. Changes only the limit, no data. Safe to run again.
alter table public.designs drop constraint if exists designs_story_check;
alter table public.designs add constraint designs_story_check check (char_length(story) <= 1000);
select conname, pg_get_constraintdef(oid) from pg_constraint where conrelid = 'public.designs'::regclass and contype = 'c' order by 1;
