-- Table permissions, Dec 28 2026: the app writes only through functions, so the write permissions Supabase hands out by default are taken away as a second lock
-- behind row level security. Copy of this file at the end of schema.sql. Safe to run again; run it LAST. A new table that the app reads directly needs its own grant.
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated using (id = auth.uid());
revoke insert, update, delete, truncate, references, trigger on all tables in schema public from anon, authenticated;
grant update (display_name, show_global, avatar, photo_v) on public.profiles to authenticated;
revoke select on all tables in schema public from anon;
grant select on public.games to anon;
revoke select on public.feedback, public.usage_events, public.reports, public.name_blocklist from authenticated;
