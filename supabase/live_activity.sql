---------------------------------------------------------------- lock screen card updates (iPhone Live Activity, Dec 2026)
-- While the card is up the app registers its push token with the day's sessions (works signed out). Every minute the `push` edge function ({"live": true})
-- moves each card to what is on track or next, and sends only when that changes. Rows live at most 9 hours (iOS ends an activity after about 8).
create table if not exists public.live_tokens (
  token      text primary key,
  track      text not null check (track ~ '^[a-z0-9-]{1,40}$'),
  plan       jsonb not null,                 -- [{n: session, r: series, k: kind, s: start ms, e: end ms, p: series rank}]
  sig        text not null default '',       -- what the card was last told
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '9 hours'
);
-- the token is hex, 32 to 400 characters (Postgres regexes cannot repeat more than 255 times, so the length is checked on its own)
alter table public.live_tokens drop constraint if exists live_tokens_token_check;
alter table public.live_tokens add constraint live_tokens_token_check check (token ~ '^[0-9a-f]+$' and char_length(token) between 32 and 400);
alter table public.live_tokens enable row level security;     -- no policies: only the functions below and the service role touch it
revoke all on public.live_tokens from anon, authenticated;
create or replace function public.register_live(p_token text, p_track text, p_plan jsonb) returns void language plpgsql security definer set search_path = public as $$
begin
  if p_plan is null or jsonb_typeof(p_plan) <> 'array' or jsonb_array_length(p_plan) not between 1 and 40 or length(p_plan::text) > 8000 then raise exception 'bad plan'; end if;
  delete from public.live_tokens where expires_at < now();
  if not exists (select 1 from public.live_tokens where token = p_token) and
     ((select count(*) from public.live_tokens) >= 2000 or (select count(*) from public.live_tokens where created_at > now() - interval '1 minute') >= 60) then raise exception 'busy'; end if;
  insert into public.live_tokens(token, track, plan) values (p_token, p_track, p_plan)
    on conflict (token) do update set track = excluded.track, plan = excluded.plan, sig = '';
end $$;
create or replace function public.unregister_live(p_token text) returns void language sql security definer set search_path = public as $$
  delete from public.live_tokens where token = p_token
$$;
revoke all on function public.register_live(text, text, jsonb) from public;
revoke all on function public.unregister_live(text) from public;
grant execute on function public.register_live(text, text, jsonb) to anon, authenticated;
grant execute on function public.unregister_live(text) to anon, authenticated;
do $$ begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'live-cards';
  perform cron.schedule('live-cards', '* * * * *', $cron$
    select net.http_post(url := 'https://hspehgxhksctfegcfgyv.supabase.co/functions/v1/push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', (select value from private.config where key = 'push_secret')),
      body := '{"live": true}'::jsonb)
    where exists (select 1 from public.live_tokens where expires_at > now())
  $cron$);
exception when others then raise notice 'pg_cron not set up (%): enable the pg_cron extension in Database > Extensions, then run this file again', sqlerrm;
end $$;
