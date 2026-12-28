-- Owner stats page (tracksidepass.com/stats/, Dec 21 2026). Also copied at the end of schema.sql: keep them in step.
-- Only the account whose id is in private.config key 'stats_owner' can read anything. Set it once:
--   insert into private.config(key,value) select 'stats_owner', id::text from auth.users where email = '<owner email>' on conflict (key) do update set value = excluded.value;
-- Ad landing pages (rolex24/) send ev 'lp' through track_events() with arg '<page>:view' or '<page>:tap' (':fb' added when the visit came from a Meta ad).
-- 'lp' rows are browser visits, not app users, so every people count below (and daily_stats) leaves them out.
-- usage_exclude lists devices that are not counted (the owner's own phone, Dec 21 2026): track_events drops their new events and the stats ignore their old ones.
--   Add one:  insert into public.usage_exclude values ('<device id>', 'why') on conflict do nothing;   Undo: delete from public.usage_exclude where did = '<device id>';
create table if not exists public.usage_exclude (did text primary key, why text);
alter table public.usage_exclude enable row level security;
revoke all on public.usage_exclude from anon, authenticated;

create or replace function public.track_events(p_did text, p_plat text, p_ev jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare e jsonb;
begin
  if p_did is null or length(p_did) < 8 or length(p_did) > 64 then return; end if;
  if p_ev is null or jsonb_typeof(p_ev) <> 'array' then return; end if;
  if exists (select 1 from public.usage_exclude where did = p_did) then return; end if;
  if (select count(*) from public.usage_events where did = p_did and day = ((now() at time zone 'utc')::date)) > 400 then return; end if;
  -- all phones together: a made-up device id gets round the line above. shortcut: 50,000 a day (busiest day of 2026: 490), raise it before real use comes near
  if (select count(*) from public.usage_events where day = ((now() at time zone 'utc')::date)) >= 50000 then return; end if;
  for e in select value from jsonb_array_elements(p_ev) limit 30 loop
    if (e->>'ev') in ('open', 'screen', 'track', 'pick', 'going', 'directions', 'checkin')
       or ((e->>'ev') = 'lp' and (e->>'arg') ~ '^[a-z0-9]{1,20}:(view|tap)(:fb)?$')
       or ((e->>'ev') = 'perm' and (e->>'arg') ~ '^(alerts|location):(granted|denied|prompt|none)$')
       or ((e->>'ev') = 'attrack' and (e->>'arg') ~ '^[a-z0-9-]{1,40}$') then
      insert into public.usage_events (did, plat, ev, arg) values (p_did, left(coalesce(p_plat, ''), 12), e->>'ev', left(e->>'arg', 60));
    end if;
  end loop;
end $$;
revoke all on function public.track_events(text, text, jsonb) from public;
grant execute on function public.track_events(text, text, jsonb) to anon, authenticated;

-- the Monday email's totals: app users only
create or replace function public.daily_stats(p_from date, p_to date)
returns jsonb language sql security definer set search_path = public as $$
  with u as (select * from usage_events where ev not in ('lp', 'perm', 'attrack') and did not in (select did from usage_exclude))
  select jsonb_build_object(
    'people', (select count(distinct did) from u where day between p_from and p_to),
    'opens', (select count(*) from u where ev = 'open' and day between p_from and p_to),
    'new_people', (select count(*) from (select did, min(day) as first_day from u group by did) f where first_day between p_from and p_to),
    'picks', (select count(*) from u where ev = 'pick' and day between p_from and p_to),
    'checkins', (select count(*) from u where ev = 'checkin' and day between p_from and p_to),
    'top_tracks', coalesce((select jsonb_agg(jsonb_build_array(arg, n)) from (select arg, count(distinct did) as n from u where ev = 'track' and day between p_from and p_to group by arg order by n desc, arg limit 5) t), '[]'::jsonb),
    'top_screens', coalesce((select jsonb_agg(jsonb_build_array(arg, n)) from (select arg, count(distinct did) as n from u where ev = 'screen' and day between p_from and p_to group by arg order by n desc, arg limit 5) s), '[]'::jsonb)
  )
$$;
revoke all on function public.daily_stats(date, date) from public, anon, authenticated;
grant execute on function public.daily_stats(date, date) to service_role;

-- what each ad campaign cost, typed in on the stats page (the total so far, from Ads Manager)
create table if not exists public.ad_spend (
  id       bigint generated always as identity primary key,
  campaign text not null check (char_length(campaign) between 1 and 60),
  start_day date not null,
  end_day   date,
  spent    numeric(10,2) not null check (spent >= 0),
  updated_at timestamptz not null default now()
);
-- ignored: a campaign in the same Meta ad account that is not about Trackside Pass (the owner's other business); kept, never shown
alter table public.ad_spend add column if not exists ignored boolean not null default false;
alter table public.ad_spend enable row level security;
revoke all on public.ad_spend from anon, authenticated;

-- the owner, or the daily owner report (tools/owner_report.mjs, service-role key)
create or replace function public.is_stats_owner() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(auth.role() = 'service_role', false)
      or (auth.uid() is not null and exists (select 1 from private.config where key = 'stats_owner' and value = auth.uid()::text))
$$;
revoke all on function public.is_stats_owner() from public, anon;
grant execute on function public.is_stats_owner() to authenticated;

create or replace function public.stats_spend_save(p_id bigint, p_campaign text, p_start date, p_end date, p_spent numeric)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_stats_owner() then raise exception 'not allowed'; end if;
  if p_id is null then insert into ad_spend (campaign, start_day, end_day, spent) values (p_campaign, p_start, p_end, p_spent);
  else update ad_spend set campaign = p_campaign, start_day = p_start, end_day = p_end, spent = p_spent, updated_at = now() where id = p_id; end if;
end $$;
create or replace function public.stats_spend_delete(p_id bigint) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_stats_owner() then raise exception 'not allowed'; end if;
  delete from ad_spend where id = p_id;
end $$;
create or replace function public.stats_spend_ignore(p_id bigint, p_ignored boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_stats_owner() then raise exception 'not allowed'; end if;
  update ad_spend set ignored = p_ignored where id = p_id;
end $$;
revoke all on function public.stats_spend_ignore(bigint, boolean) from public, anon;
grant execute on function public.stats_spend_ignore(bigint, boolean) to authenticated;
revoke all on function public.stats_spend_save(bigint, text, date, date, numeric) from public, anon;
revoke all on function public.stats_spend_delete(bigint) from public, anon;
grant execute on function public.stats_spend_save(bigint, text, date, date, numeric) to authenticated;
grant execute on function public.stats_spend_delete(bigint) to authenticated;

create or replace function public.owner_stats(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.is_stats_owner() then raise exception 'not allowed'; end if;
  with u as (select * from usage_events where ev not in ('lp', 'perm', 'attrack') and did not in (select did from usage_exclude)),
  firsts as (select did, min(day) as first_day, (array_agg(plat order by at))[1] as plat from u group by did),
  rng as (select * from u where day between p_from and p_to)
  select jsonb_build_object(
    'from', p_from, 'to', p_to,
    'days', coalesce((select jsonb_agg(jsonb_build_object('day', d::date,
        'people', (select count(distinct did) from u where day = d::date),
        'opens', (select count(*) from u where day = d::date and ev = 'open'),
        'new', (select count(*) from firsts where first_day = d::date),
        'new_ios', (select count(*) from firsts where first_day = d::date and plat = 'ios'),
        'new_android', (select count(*) from firsts where first_day = d::date and plat = 'android'),
        'ios', (select count(distinct did) from u where day = d::date and plat = 'ios'),
        'android', (select count(distinct did) from u where day = d::date and plat = 'android'),
        'lp_view', (select count(distinct did) from usage_events where ev = 'lp' and day = d::date and arg like '%:view%'),
        'lp_tap', (select count(distinct did) from usage_events where ev = 'lp' and day = d::date and arg like '%:tap%'),
        'signups', (select count(*) from profiles where (created_at at time zone 'utc')::date = d::date)
      ) order by d) from generate_series(p_from - 28, p_to, interval '1 day') d), '[]'::jsonb),
    'people', (select count(distinct did) from rng),
    'new', (select count(*) from firsts where first_day between p_from and p_to),
    'all_time', (select count(*) from firsts),
    'plat', coalesce((select jsonb_object_agg(coalesce(nullif(plat, ''), '?'), n) from (select plat, count(distinct did) n from rng group by plat) x), '{}'::jsonb),
    -- of the people first seen in each week, how many opened the app again 1 to 7 days, and 8 to 30 days, after their first day
    'cohorts', coalesce((select jsonb_agg(c order by c->>'week' desc) from (
        select jsonb_build_object('week', date_trunc('week', f.first_day)::date, 'n', count(*),
          'back7', count(*) filter (where exists (select 1 from u where u.did = f.did and u.day between f.first_day + 1 and f.first_day + 7)),
          'back30', count(*) filter (where exists (select 1 from u where u.did = f.did and u.day between f.first_day + 8 and f.first_day + 30))) c
        from firsts f where f.first_day >= p_to - 84 group by date_trunc('week', f.first_day)) w), '[]'::jsonb),
    'screens', coalesce((select jsonb_agg(jsonb_build_array(arg, n, t)) from (select arg, count(distinct did) n, count(*) t from rng where ev = 'screen' group by arg order by n desc, arg limit 20) s), '[]'::jsonb),
    'tracks', coalesce((select jsonb_agg(jsonb_build_array(arg, n, t)) from (select arg, count(distinct did) n, count(*) t from rng where ev = 'track' group by arg order by n desc, arg limit 20) s), '[]'::jsonb),
    'features', coalesce((select jsonb_object_agg(ev, jsonb_build_array(n, t)) from (select ev, count(distinct did) n, count(*) t from rng where ev in ('pick', 'going', 'directions', 'checkin') group by ev) s), '{}'::jsonb),
    'accounts', jsonb_build_object('total', (select count(*) from profiles), 'new', (select count(*) from profiles where (created_at at time zone 'utc')::date between p_from and p_to),
                                   'early', (select count(*) from early_access)),
    'spend', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'campaign', campaign, 'start', start_day, 'end', end_day, 'spent', spent, 'ignored', ignored, 'updated', updated_at) order by start_day desc) from ad_spend), '[]'::jsonb),
    'lp', coalesce((select jsonb_agg(jsonb_build_array(arg, n)) from (select arg, count(distinct did) n from usage_events where ev = 'lp' and day between p_from and p_to group by arg order by arg) s), '[]'::jsonb),
    'feedback', coalesce((select jsonb_agg(jsonb_build_object('at', at, 'kind', kind, 'msg', msg, 'screen', ctx->>'screen', 'plat', ctx->>'plat') order by at desc) from (select * from feedback order by at desc limit 15) f), '[]'::jsonb)
  ) into r;
  return r;
end $$;
revoke all on function public.owner_stats(date, date) from public, anon;
grant execute on function public.owner_stats(date, date) to authenticated;

-- App Store numbers, one row per day, written by tools/app_store_daily.mjs (GitHub Actions, daily) from Apple's Sales report:
-- downloads = first-time downloads, redownloads = the same Apple ID again, updates. countries = {code: downloads}.
create table if not exists public.app_store_daily (
  day date primary key,
  downloads int not null default 0,
  redownloads int not null default 0,
  updates int not null default 0,
  countries jsonb not null default '{}'::jsonb,
  fetched_at timestamptz not null default now()
);
alter table public.app_store_daily enable row level security;
revoke all on public.app_store_daily from anon, authenticated;

-- Of the people first seen between p_from and p_to: how many did something real on their first day (opened a track, a pick,
-- I'm going, directions or a check-in), and how many opened the app again 1-7 and 8-30 days later.
-- back7 / back30 count only people whose 7 / 30 days are over: divide them by old7 / old30, never by n.
create or replace function public._stats_cohort(p_from date, p_to date) returns jsonb language sql stable security definer set search_path = public as $$
  with u as (select * from usage_events where ev not in ('lp', 'perm', 'attrack') and did not in (select did from usage_exclude)),
  f as (select did, min(day) as d0 from u group by did having min(day) between p_from and p_to)
  select jsonb_build_object('n', count(*),
    'day1', count(*) filter (where exists (select 1 from u where u.did = f.did and u.day = f.d0 and u.ev in ('track', 'pick', 'going', 'directions', 'checkin'))),
    'back7', count(*) filter (where f.d0 <= current_date - 7 and exists (select 1 from u where u.did = f.did and u.day between f.d0 + 1 and f.d0 + 7)),
    'back30', count(*) filter (where f.d0 <= current_date - 30 and exists (select 1 from u where u.did = f.did and u.day between f.d0 + 8 and f.d0 + 30)),
    'old7', count(*) filter (where f.d0 <= current_date - 7), 'old30', count(*) filter (where f.d0 <= current_date - 30))
  from f
$$;
revoke all on function public._stats_cohort(date, date) from public, anon, authenticated;

create or replace function public.owner_stats_more(p_from date, p_to date) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.is_stats_owner() then raise exception 'not allowed'; end if;
  select jsonb_build_object(
    'cohort', public._stats_cohort(p_from, p_to),
    'perms', coalesce((select jsonb_object_agg(arg, n) from (select arg, count(*) n from (select distinct on (did, split_part(arg, ':', 1)) did, arg from usage_events
               where ev = 'perm' and day between p_from and p_to and did not in (select did from usage_exclude) order by did, split_part(arg, ':', 1), at desc) x group by arg) y), '{}'::jsonb),
    'attrack', coalesce((select jsonb_agg(jsonb_build_array(arg, n, days, first, last) order by last desc) from (select arg, count(distinct did) n, count(distinct day) days, min(day) first, max(day) last from usage_events
               where ev = 'attrack' and day between p_from and p_to and did not in (select did from usage_exclude) group by arg) z), '[]'::jsonb),
    'appstore', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'downloads', downloads, 'redownloads', redownloads, 'updates', updates, 'countries', countries) order by day)
               from app_store_daily where day between p_from - 28 and p_to), '[]'::jsonb),
    'appstore_last', (select max(day) from app_store_daily)
  ) into r;
  return r;
end $$;
revoke all on function public.owner_stats_more(date, date) from public, anon;
grant execute on function public.owner_stats_more(date, date) to authenticated;
grant execute on function public.owner_stats(date, date) to service_role;
grant execute on function public.owner_stats_more(date, date) to service_role;
grant all on public.app_store_daily, public.ad_spend to service_role;

-- Two cards of the stats page (Dec 26 2026).
-- weekends: p_weekends = [{from, to}] from dist/stats/weekends.json (tools/stats_weekends.js), oldest first. For each one: n = people who used the
--   app during it, new = those seen for the first time then, next = those who used it during the following weekend too. The day after `to` counts
--   as well, because a Sunday evening in America is already Monday in UTC. Browser-only visitors (before Dec 19 2026) are left out.
-- path: iPhone users first seen between p_from and p_to: opened, did something real, tapped I'm going, allowed alerts (their latest answer), at any
--   time since. downloads = Apple's first downloads on the same days.
create or replace function public.owner_stats_path(p_from date, p_to date, p_weekends jsonb) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.is_stats_owner() then raise exception 'not allowed'; end if;
  with u as (select * from usage_events where ev not in ('lp', 'perm', 'attrack') and did not in (select did from usage_exclude)),
  p as (select did, min(day) as d0, (array_agg(plat order by at))[1] as plat from u group by did having bool_or(plat not in ('web', 'pwa'))),
  w as (select ord, (x->>'from')::date as a, (x->>'to')::date + 1 as b from jsonb_array_elements(coalesce(p_weekends, '[]'::jsonb)) with ordinality t(x, ord)),
  seen as (select distinct w.ord, p.did, (p.d0 between w.a and w.b) as fresh from w join u on u.day between w.a and w.b join p on p.did = u.did),
  f as (select did from p where plat = 'ios' and d0 between p_from and p_to),
  al as (select distinct on (did) did, arg from usage_events where ev = 'perm' and arg like 'alerts:%' order by did, at desc)
  select jsonb_build_object(
    'weekends', coalesce((select jsonb_agg(jsonb_build_object('from', w.a, 'n', (select count(*) from seen s where s.ord = w.ord),
        'new', (select count(*) from seen s where s.ord = w.ord and s.fresh),
        'next', (select count(*) from seen s join seen s2 on s2.did = s.did and s2.ord = s.ord + 1 where s.ord = w.ord)) order by w.ord) from w), '[]'::jsonb),
    'path', (select jsonb_build_object('opened', count(*),
        'real', count(*) filter (where exists (select 1 from u where u.did = f.did and u.ev in ('track', 'pick', 'going', 'directions', 'checkin'))),
        'going', count(*) filter (where exists (select 1 from u where u.did = f.did and u.ev = 'going')),
        'alerts', count(*) filter (where exists (select 1 from al where al.did = f.did and al.arg = 'alerts:granted'))) from f),
    'downloads', (select coalesce(sum(downloads), 0) from app_store_daily where day between p_from and p_to)
  ) into r;
  return r;
end $$;
revoke all on function public.owner_stats_path(date, date, jsonb) from public, anon;
grant execute on function public.owner_stats_path(date, date, jsonb) to authenticated, service_role;
