-- The key of the page on trial (js/trial.js, data/trial.bin): testers only (public.league_testers), null for everyone else.
-- The key itself is in private.config, name trial_key; it is never written in this repository.
create or replace function public.trial_key() returns text language sql stable security definer set search_path = public as $$
  select value from private.config where key = 'trial_key' and exists (select 1 from public.league_testers where user_id = auth.uid())
$$;
revoke all on function public.trial_key() from public, anon;
grant execute on function public.trial_key() to authenticated;
