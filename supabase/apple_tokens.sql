-- ---- Sign in with Apple: the Apple token kept for cancelling at account deletion (Dec 18 2026; also at the end of schema.sql) ----
-- At sign-in the app sends Apple's one-time code to the edge function apple-revoke, which swaps it for Apple's refresh token and stores it here.
-- At account deletion the function takes it back out and revokes it at Apple, so deleting needs no second Apple sheet.
-- Locked: no direct access for anyone; the two functions run only with the service role (the edge function). The row goes with the account.
create schema if not exists private;
create table if not exists private.apple_tokens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  refresh_token text not null,
  stored_at timestamptz not null default now()
);
alter table private.apple_tokens enable row level security;
revoke all on private.apple_tokens from public, anon, authenticated;

create or replace function public.apple_token_put(p_user uuid, p_token text) returns void
language sql security definer set search_path = private, public as $$
  insert into private.apple_tokens(user_id, refresh_token) values (p_user, p_token)
  on conflict (user_id) do update set refresh_token = excluded.refresh_token, stored_at = now();
$$;
-- returns the token and forgets it in one step
create or replace function public.apple_token_take(p_user uuid) returns text
language sql security definer set search_path = private, public as $$
  delete from private.apple_tokens where user_id = p_user returning refresh_token;
$$;
revoke all on function public.apple_token_put(uuid, text) from public, anon, authenticated;
revoke all on function public.apple_token_take(uuid) from public, anon, authenticated;
grant execute on function public.apple_token_put(uuid, text) to service_role;
grant execute on function public.apple_token_take(uuid) to service_role;
