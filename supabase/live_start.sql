---------------------------------------------------------------- lock screen card: push-to-start (iPhone build 13+, iOS 17.2+, Dec 5 2026)
-- iOS only lets the app START a card while it is open. With push-to-start the phone gives one token per app (not per card); while the phone is at a track the
-- app registers it with the day's sessions, and the `push` edge function starts the card itself when a session goes on track ({"live": true}, same job).
-- The card Apple starts gets its own update token, which the phone sends to register_live_pushed (works with the app in the background), so it can be ended.
-- Idempotent: run once in the SQL Editor (the same block is at the end of schema.sql).
create table if not exists public.live_start (
  token      text primary key,
  track      text not null check (track ~ '^[a-z0-9-]{1,40}$'),
  plan       jsonb not null,
  started    bigint not null default 0,      -- start (ms) of the last session a card was started for, so each session starts once
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 hours'
);
alter table public.live_start drop constraint if exists live_start_token_check;
alter table public.live_start add constraint live_start_token_check check (token ~ '^[0-9a-f]+$' and char_length(token) between 32 and 400);
alter table public.live_start enable row level security;
revoke all on public.live_start from anon, authenticated;
create or replace function public.register_live_start(p_token text, p_track text, p_plan jsonb) returns void language plpgsql security definer set search_path = public as $$
begin
  if p_plan is null or jsonb_typeof(p_plan) <> 'array' or jsonb_array_length(p_plan) not between 1 and 40 or length(p_plan::text) > 8000 then raise exception 'bad plan'; end if;
  delete from public.live_start where expires_at < now();
  if not exists (select 1 from public.live_start where token = p_token) and
     ((select count(*) from public.live_start) >= 2000 or (select count(*) from public.live_start where created_at > now() - interval '1 minute') >= 60) then raise exception 'busy'; end if;
  insert into public.live_start(token, track, plan) values (p_token, p_track, p_plan)
    on conflict (token) do update set started = case when public.live_start.track = excluded.track then public.live_start.started else 0 end,
      track = excluded.track, plan = excluded.plan, expires_at = now() + interval '14 hours';
end $$;
create or replace function public.unregister_live_start(p_token text) returns void language sql security definer set search_path = public as $$
  delete from public.live_start where token = p_token
$$;
-- links a card to its phone: start_token says which push-to-start row a card belongs to, so the server never starts a second card on a phone that has one up
alter table public.live_tokens add column if not exists start_token text;
-- a card (started by Apple, or by the app) joins live_tokens with the plan of the phone's push-to-start row
create or replace function public.register_live_pushed(p_start text, p_token text) returns void language plpgsql security definer set search_path = public as $$
declare r public.live_start;
begin
  if p_token !~ '^[0-9a-f]+$' or char_length(p_token) not between 32 and 400 then raise exception 'bad token'; end if;
  select * into r from public.live_start where token = p_start and expires_at > now();
  if not found then return; end if;
  insert into public.live_tokens(token, track, plan, start_token) values (p_token, r.track, r.plan, p_start)
    on conflict (token) do update set start_token = excluded.start_token;
end $$;
revoke all on function public.register_live_start(text, text, jsonb) from public;
revoke all on function public.unregister_live_start(text) from public;
revoke all on function public.register_live_pushed(text, text) from public;
grant execute on function public.register_live_start(text, text, jsonb) to anon, authenticated;
grant execute on function public.unregister_live_start(text) to anon, authenticated;
grant execute on function public.register_live_pushed(text, text) to anon, authenticated;
do $$ begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'live-cards';
  perform cron.schedule('live-cards', '* * * * *', $cron$
    select net.http_post(url := 'https://hspehgxhksctfegcfgyv.supabase.co/functions/v1/push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', (select value from private.config where key = 'push_secret')),
      body := '{"live": true}'::jsonb)
    where exists (select 1 from public.live_tokens where expires_at > now()) or exists (select 1 from public.live_start where expires_at > now())
  $cron$);
exception when others then raise notice 'pg_cron not set up (%)', sqlerrm;
end $$;
