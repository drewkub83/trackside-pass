---------------------------------------------------------------- lock screen card: push-to-start (iPhone build 13+, iOS 17.2+, Dec 5 2026)
-- iOS only lets the app START a card while it is open. With push-to-start the phone gives one token per app; the phone registers it for a track and a
-- time window when it arrives there (also with the app closed) or when the weekend is marked "I'm going". Every minute the `push` edge function
-- ({"live": true}) reads that track's timetable from the site and starts, moves and ends the cards.
-- Idempotent: run once in the SQL Editor (the same block is at the end of schema.sql).
drop table if exists public.live_start;
create table public.live_start (
  token      text not null,
  track      text not null check (track ~ '^[a-z0-9-]{1,40}$'),
  started    bigint not null default 0,      -- start (ms) of the last session a card was started for, so each session starts once
  from_at    timestamptz not null default now(),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (token, track)
);
alter table public.live_start add constraint live_start_token_check check (token ~ '^[0-9a-f]+$' and char_length(token) between 32 and 400);
alter table public.live_start enable row level security;
revoke all on public.live_start from anon, authenticated;
drop function if exists public.register_live_start(text, text, jsonb);
drop function if exists public.unregister_live_start(text);
drop function if exists public.register_live_pushed(text, text);
create or replace function public.register_live_start(p_token text, p_track text, p_from bigint, p_until bigint) returns void language plpgsql security definer set search_path = public as $$
declare f timestamptz := to_timestamp(p_from / 1000.0); u timestamptz := to_timestamp(p_until / 1000.0);
begin
  if u <= now() or u <= f or u - f > interval '21 days' or u > now() + interval '90 days' then raise exception 'bad window'; end if;
  delete from public.live_start where expires_at < now();
  if not exists (select 1 from public.live_start where token = p_token and track = p_track) and
     ((select count(*) from public.live_start) >= 5000 or (select count(*) from public.live_start where token = p_token) >= 25
      or (select count(*) from public.live_start where created_at > now() - interval '1 minute') >= 120) then raise exception 'busy'; end if;
  insert into public.live_start(token, track, from_at, expires_at) values (p_token, p_track, f, u)
    on conflict (token, track) do update set from_at = excluded.from_at, expires_at = excluded.expires_at;
end $$;
create or replace function public.unregister_live_start(p_token text, p_track text) returns void language sql security definer set search_path = public as $$
  delete from public.live_start where token = p_token and track = p_track
$$;
-- links a card to its phone: start_token says whose it is, so the server never starts a second card on a phone that has one up
alter table public.live_tokens add column if not exists start_token text;
create or replace function public.register_live_pushed(p_start text, p_token text, p_track text) returns void language plpgsql security definer set search_path = public as $$
begin
  if p_token !~ '^[0-9a-f]+$' or char_length(p_token) not between 32 and 400 then raise exception 'bad token'; end if;
  if not exists (select 1 from public.live_start where token = p_start and track = p_track and expires_at > now()) then return; end if;
  insert into public.live_tokens(token, track, plan, start_token) values (p_token, p_track, '[]'::jsonb, p_start)
    on conflict (token) do update set start_token = excluded.start_token;
end $$;
revoke all on function public.register_live_start(text, text, bigint, bigint) from public;
revoke all on function public.unregister_live_start(text, text) from public;
revoke all on function public.register_live_pushed(text, text, text) from public;
grant execute on function public.register_live_start(text, text, bigint, bigint) to anon, authenticated;
grant execute on function public.unregister_live_start(text, text) to anon, authenticated;
grant execute on function public.register_live_pushed(text, text, text) to anon, authenticated;
do $$ begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'live-cards';
  perform cron.schedule('live-cards', '* * * * *', $cron$
    select net.http_post(url := 'https://hspehgxhksctfegcfgyv.supabase.co/functions/v1/push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', (select value from private.config where key = 'push_secret')),
      body := '{"live": true}'::jsonb)
    where exists (select 1 from public.live_tokens where expires_at > now())
       or exists (select 1 from public.live_start where expires_at > now() and from_at <= now())
  $cron$);
exception when others then raise notice 'pg_cron not set up (%)', sqlerrm;
end $$;
