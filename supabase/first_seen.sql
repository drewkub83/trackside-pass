-- ---------------------------------------------------------------- early users (Dec 17 2026)
-- Idempotent: safe to run more than once. Copied at the end of schema.sql (keep the two in step).
-- The app keeps the first day it was opened on each phone (localStorage paddock:firstSeen). When the person is signed in,
-- note_first_seen() stores the EARLIEST day any of their phones reported, plus when the server first heard of it.
-- `first_seen` comes from the phone and could be edited by a determined person; `noted_at` is the server's own clock and
-- profiles.created_at the account's own start, and neither can be backdated. The plan: everyone who used the app before
-- the subscription starts (after the Rolex 24, Jan 2027) gets the first paid year free. iPhone users are also covered by
-- Apple's own record of the first install (AppTransaction.originalPurchaseDate), which needs no table.
-- No one can read the table directly: not even the owner's own row (the function returns the kept day).
create table if not exists public.early_access (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  first_seen date not null,
  noted_at   timestamptz not null default now()
);
alter table public.early_access enable row level security;
revoke all on public.early_access from anon, authenticated;

create or replace function public.note_first_seen(p_day date) returns date language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); d date;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  -- the app did not exist before Sept 2026; a day in the future is the phone's clock being wrong
  d := greatest(date '2026-09-01', least(p_day, current_date + 1));
  insert into public.early_access(user_id, first_seen) values (uid, d)
    on conflict (user_id) do update set first_seen = least(public.early_access.first_seen, excluded.first_seen);
  return (select first_seen from public.early_access where user_id = uid);
end $$;
revoke all on function public.note_first_seen(date) from public, anon;
grant execute on function public.note_first_seen(date) to authenticated;

-- To read later (SQL Editor, as the owner):
--   select count(*) filter (where least(e.first_seen, p.created_at::date, e.noted_at::date) < date '2027-02-01') as early,
--          count(*) as all_accounts
--   from public.profiles p left join public.early_access e on e.user_id = p.id;
