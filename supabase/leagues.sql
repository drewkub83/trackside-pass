---------------------------------------------------------------- leagues (Dec 8 2026; design: docs/leagues-design.md)
-- Private Pick your podium leagues. HIDDEN until launch: only testers (public.league_testers) can create one, and someone who is
-- given a tester's join code can join. Everything goes through the functions below; no table is readable or writable by the app.
-- Paste the whole block into the Supabase SQL Editor (safe to run again). The same block ends supabase/schema.sql: keep them in step.
--
--   Add a tester:   insert into public.league_testers select id from public.profiles where lower(display_name) = lower('THEIR NAME') on conflict do nothing;
--   Launch to all:  insert into private.config values ('leagues_open', '1') on conflict (key) do update set value = '1';
--   Hide again:     delete from private.config where key = 'leagues_open';

create schema if not exists private;
create table if not exists private.config (key text primary key, value text not null);
alter table public.profiles add column if not exists league_push boolean not null default true;   -- Settings > League notifications

create table if not exists public.leagues (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (name ~ '^[A-Za-z0-9][A-Za-z0-9 _.''-]{1,22}[A-Za-z0-9]$'),
  code       text unique not null default upper(substr(md5(random()::text || gen_random_uuid()::text), 1, 8)),
  owner      uuid references auth.users(id) on delete set null,   -- null (account deleted): the longest-standing member acts as owner
  created_by uuid,
  created_at timestamptz not null default now()
);
create table if not exists public.league_members (
  league_id uuid not null references public.leagues(id) on delete cascade,
  user_id   uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (league_id, user_id)
);
create index if not exists league_members_user on public.league_members (user_id);
create table if not exists public.league_testers (user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.leagues enable row level security;          -- no policies on purpose
alter table public.league_members enable row level security;
alter table public.league_testers enable row level security;
revoke all on public.leagues, public.league_members, public.league_testers from anon, authenticated;

create or replace function public._league_can_create(uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from private.config where key = 'leagues_open' and value = '1') or exists (select 1 from public.league_testers where user_id = uid)
$$;
create or replace function public._league_owner(p_league uuid) returns uuid language sql stable security definer set search_path = public as $$
  select coalesce((select owner from public.leagues where id = p_league),
                  (select user_id from public.league_members where league_id = p_league order by joined_at, user_id limit 1))
$$;
create or replace function public._league_member(p_league uuid, uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.league_members where league_id = p_league and user_id = uid)
$$;
-- the table of one league: season (p_game null) or one weekend
create or replace function public._league_table(p_league uuid, p_year int, p_game text)
returns table (rank bigint, user_id uuid, display_name text, points bigint, possible bigint, weekends bigint, winners bigint)
language sql stable security definer set search_path = public as $$
  with tot as (
    select m.user_id, p.display_name,
           coalesce(sum(s.pts), 0)::bigint as points, coalesce(sum(s.mx), 0)::bigint as possible,
           count(distinct s.game_key) as weekends,
           coalesce(sum(case when s.won_class then 1 else 0 end), 0)::bigint as winners
    from public.league_members m
    join public.profiles p on p.id = m.user_id
    left join public.pick_scores s on s.user_id = m.user_id and s.yr = p_year and (p_game is null or s.game_key = p_game)
    where m.league_id = p_league
    group by m.user_id, p.display_name
  )
  select dense_rank() over (order by points desc), user_id, display_name, points, possible, weekends, winners from tot
$$;

-- everything the Leagues list needs, and whether to show Leagues at all
create or replace function public.my_leagues(p_year int) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); can boolean; res jsonb;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  can := public._league_can_create(uid);
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', l.id, 'name', l.name, 'members', (select count(*) from public.league_members x where x.league_id = l.id),
           'rank', me.rank, 'points', me.points, 'leader', top.display_name, 'leader_points', top.points) order by lower(l.name)), '[]'::jsonb)
    into res
    from public.league_members m
    join public.leagues l on l.id = m.league_id
    left join lateral (select t.rank, t.points from public._league_table(l.id, p_year, null) t where t.user_id = uid) me on true
    left join lateral (select t.display_name, t.points from public._league_table(l.id, p_year, null) t order by t.rank, lower(t.display_name) limit 1) top on true
    where m.user_id = uid;
  return jsonb_build_object('enabled', can or jsonb_array_length(res) > 0, 'can_create', can, 'leagues', res);
end $$;

create or replace function public.create_league(p_name text) returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); nm text := btrim(p_name); l public.leagues;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not exists (select 1 from public.profiles where id = uid) then raise exception 'Choose your name first' using errcode = '22023'; end if;
  if not public._league_can_create(uid) then raise exception 'Leagues are not open yet' using errcode = '42501'; end if;
  if nm is null or nm !~ '^[A-Za-z0-9][A-Za-z0-9 _.''-]{1,22}[A-Za-z0-9]$' then raise exception 'League names are 3 to 24 letters, numbers, spaces, dots, dashes or apostrophes' using errcode = '22023'; end if;
  if not public.name_ok(nm) then raise exception 'Please choose a different name' using errcode = '22023'; end if;
  if (select count(*) from public.league_members where user_id = uid) >= 5 then raise exception 'You can be in up to 5 leagues' using errcode = '22023'; end if;
  if (select count(*) from public.leagues where created_by = uid and created_at > now() - interval '1 day') >= 3 then raise exception 'Try again tomorrow' using errcode = '22023'; end if;
  insert into public.leagues(name, owner, created_by) values (nm, uid, uid) returning * into l;
  insert into public.league_members(league_id, user_id) values (l.id, uid);
  return jsonb_build_object('id', l.id, 'name', l.name, 'code', l.code);
end $$;

create or replace function public.join_league(p_code text) returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); l public.leagues;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not exists (select 1 from public.profiles where id = uid) then raise exception 'Choose your name first' using errcode = '22023'; end if;
  select * into l from public.leagues where code = upper(btrim(p_code)) for update;
  if l.id is null then raise exception 'No league with that code' using errcode = '22023'; end if;
  if public._league_member(l.id, uid) then return jsonb_build_object('id', l.id, 'name', l.name, 'status', 'already'); end if;
  if (select count(*) from public.league_members where league_id = l.id) >= 30 then raise exception 'That league is full' using errcode = '22023'; end if;
  if (select count(*) from public.league_members where user_id = uid) >= 5 then raise exception 'You can be in up to 5 leagues' using errcode = '22023'; end if;
  insert into public.league_members(league_id, user_id) values (l.id, uid);
  -- tell the owner (an in-app notice, and a push through the notifications trigger), unless they switched league notices off; once a day per person
  insert into public.notifications(user_id, type, data)
    select o.id, 'league_joined', jsonb_build_object('from', uid, 'name', me.display_name, 'league', l.name)
    from public.profiles o, public.profiles me
    where o.id = public._league_owner(l.id) and o.id <> uid and me.id = uid and o.league_push
      and not exists (select 1 from public.notifications n where n.user_id = o.id and n.type = 'league_joined' and n.data->>'from' = uid::text and n.data->>'league' = l.name and n.created_at > now() - interval '1 day');
  return jsonb_build_object('id', l.id, 'name', l.name, 'status', 'joined');
end $$;

create or replace function public.league_view(p_league uuid, p_year int, p_game text default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); l public.leagues; own uuid; rows jsonb;
begin
  if uid is null or not public._league_member(p_league, uid) then raise exception 'You are not in that league' using errcode = '42501'; end if;
  select * into l from public.leagues where id = p_league;
  own := public._league_owner(p_league);
  select jsonb_agg(jsonb_build_object('rank', t.rank, 'user_id', t.user_id, 'display_name', t.display_name, 'points', t.points, 'possible', t.possible,
           'weekends', t.weekends, 'winners', t.winners, 'is_me', t.user_id = uid, 'is_owner', t.user_id = own) order by t.rank, lower(t.display_name))
    into rows from public._league_table(p_league, p_year, p_game) t;
  return jsonb_build_object('id', l.id, 'name', l.name, 'code', l.code, 'owner', own = uid, 'members', coalesce(rows, '[]'::jsonb));
end $$;

-- members' podiums for one weekend, only once its race has started (never before: nobody can copy)
create or replace function public.league_picks(p_league uuid, p_game text) returns table (user_id uuid, display_name text, cls text, slot smallint, car text)
language sql stable security definer set search_path = public as $$
  select k.user_id, p.display_name, k.cls, k.slot, k.car
  from public.picks k join public.profiles p on p.id = k.user_id join public.games g on g.game_key = k.game_key
  where public._league_member(p_league, auth.uid()) and public._league_member(p_league, k.user_id)
    and k.game_key = p_game and now() >= g.race_start
  order by lower(p.display_name), k.cls, k.slot
$$;

create or replace function public.leave_league(p_league uuid) returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); was_owner boolean;
begin
  if uid is null or not public._league_member(p_league, uid) then return; end if;
  was_owner := public._league_owner(p_league) = uid;
  delete from public.league_members where league_id = p_league and user_id = uid;
  if not exists (select 1 from public.league_members where league_id = p_league) then delete from public.leagues where id = p_league;
  elsif was_owner then update public.leagues set owner = (select user_id from public.league_members where league_id = p_league order by joined_at, user_id limit 1) where id = p_league;
  end if;
end $$;
create or replace function public.remove_league_member(p_league uuid, p_user uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public._league_owner(p_league) is distinct from auth.uid() or p_user = auth.uid() then raise exception 'Only the owner can do that' using errcode = '42501'; end if;
  delete from public.league_members where league_id = p_league and user_id = p_user;
end $$;
create or replace function public.rename_league(p_league uuid, p_name text) returns void language plpgsql security definer set search_path = public as $$
declare nm text := btrim(p_name);
begin
  if auth.uid() is null or public._league_owner(p_league) is distinct from auth.uid() then raise exception 'Only the owner can do that' using errcode = '42501'; end if;
  if nm is null or nm !~ '^[A-Za-z0-9][A-Za-z0-9 _.''-]{1,22}[A-Za-z0-9]$' or not public.name_ok(nm) then raise exception 'Please choose a different name (3 to 24 characters)' using errcode = '22023'; end if;
  update public.leagues set name = nm where id = p_league;
end $$;
create or replace function public.reset_league_code(p_league uuid) returns text language plpgsql security definer set search_path = public as $$
declare c text := upper(substr(md5(random()::text || gen_random_uuid()::text), 1, 8));
begin
  if auth.uid() is null or public._league_owner(p_league) is distinct from auth.uid() then raise exception 'Only the owner can do that' using errcode = '42501'; end if;
  update public.leagues set code = c where id = p_league; return c;
end $$;
create or replace function public.delete_league(p_league uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public._league_owner(p_league) is distinct from auth.uid() then raise exception 'Only the owner can do that' using errcode = '42501'; end if;
  delete from public.leagues where id = p_league;
end $$;

revoke all on function public._league_can_create(uuid), public._league_owner(uuid), public._league_member(uuid, uuid), public._league_table(uuid, int, text),
  public.my_leagues(int), public.create_league(text), public.join_league(text), public.league_view(uuid, int, text), public.league_picks(uuid, text),
  public.leave_league(uuid), public.remove_league_member(uuid, uuid), public.rename_league(uuid, text), public.reset_league_code(uuid), public.delete_league(uuid)
  from public, anon, authenticated;
grant execute on function public.my_leagues(int), public.create_league(text), public.join_league(text), public.league_view(uuid, int, text), public.league_picks(uuid, text),
  public.leave_league(uuid), public.remove_league_member(uuid, uuid), public.rename_league(uuid, text), public.reset_league_code(uuid), public.delete_league(uuid)
  to authenticated;

-- ---------- results push: "You are 2nd in Pit Crew, 4 points behind Sam" ----------
-- games.scored_at is set the first time a result arrives; only games scored after this file ran are ever announced.
alter table public.games add column if not exists scored_at timestamptz;
create or replace function public._games_scored() returns trigger language plpgsql as $$
begin
  if new.result is not null and (tg_op = 'INSERT' or old.result is null) then new.scored_at := now(); end if;
  return new;
end $$;
drop trigger if exists games_scored on public.games;
create trigger games_scored before insert or update on public.games for each row execute function public._games_scored();

create table if not exists public.league_push_sent (
  user_id  uuid not null references auth.users(id) on delete cascade,
  game_key text not null,
  sent_at  timestamptz not null default now(),
  primary key (user_id, game_key)
);
alter table public.league_push_sent enable row level security;
revoke all on public.league_push_sent from anon, authenticated;

create or replace function public.set_league_push(p_on boolean) returns void language sql security definer set search_path = public as $$
  update public.profiles set league_push = coalesce(p_on, true) where id = auth.uid()
$$;
create or replace function public.league_push_on() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select league_push from public.profiles where id = auth.uid()), true)
$$;

-- Who to tell, once: members who picked a game scored 10 minutes to 36 hours ago (so a quick correction is in), in a league of 2 or
-- more; one message per person per game (their biggest league). Marks them as told in the same statement. Server only.
create or replace function public.league_push_targets() returns table (token text, platform text, game_key text, title text, body text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  return query with due as (
    select g.game_key, g.title, extract(year from g.event_start)::int as yr from public.games g
    where g.result is not null and g.scored_at between now() - interval '36 hours' and now() - interval '10 minutes'
      and not exists (select 1 from private.config where key = 'event_open' and value = '1')   -- game notifications are only about the garage once it is open to everyone
  ), who as (
    select distinct on (m.user_id, d.game_key) m.user_id, d.game_key, d.title, d.yr, l.id as league_id, l.name
    from due d
    join public.picks k on k.game_key = d.game_key
    join public.league_members m on m.user_id = k.user_id
    join public.leagues l on l.id = m.league_id
    join public.profiles p on p.id = m.user_id and p.league_push
    where (select count(*) from public.league_members x where x.league_id = l.id) >= 2
      and exists (select 1 from public.push_tokens t where t.user_id = m.user_id)
      and not exists (select 1 from public.league_push_sent s where s.user_id = m.user_id and s.game_key = d.game_key)
    order by m.user_id, d.game_key, (select count(*) from public.league_members x where x.league_id = l.id) desc, l.created_at
  ), claimed as (
    insert into public.league_push_sent(user_id, game_key) select w.user_id, w.game_key from who w
    on conflict do nothing returning user_id, game_key
  ), msg as (
    select w.user_id, w.game_key, w.title || ' is scored' as title,
      (case
         when me.rank = 1 and tie.display_name is not null then 'You are level with ' || tie.display_name || ' at the top of ' || w.name || '.'
         when me.rank = 1 and nxt.display_name is null then 'You lead ' || w.name || '.'
         when me.rank = 1 then 'You lead ' || w.name || ' by ' || (me.points - nxt.points) || ' over ' || nxt.display_name || '.'
         else 'You are ' || me.rank || (case when me.rank % 100 in (11, 12, 13) then 'th' when me.rank % 10 = 1 then 'st' when me.rank % 10 = 2 then 'nd' when me.rank % 10 = 3 then 'rd' else 'th' end)
              || ' in ' || w.name || ', ' || (top.points - me.points) || ' behind ' || top.display_name || '.'
       end) || ' +' || coalesce((select sum(s.pts) from public.pick_scores s where s.user_id = w.user_id and s.game_key = w.game_key), 0) || ' this race.' as body
    from who w
    join claimed c on c.user_id = w.user_id and c.game_key = w.game_key
    join lateral (select t.rank, t.points from public._league_table(w.league_id, w.yr, null) t where t.user_id = w.user_id) me on true
    join lateral (select t.display_name, t.points from public._league_table(w.league_id, w.yr, null) t order by t.rank, lower(t.display_name) limit 1) top on true
    left join lateral (select t.display_name from public._league_table(w.league_id, w.yr, null) t where t.rank = 1 and t.user_id <> w.user_id order by lower(t.display_name) limit 1) tie on true
    left join lateral (select t.display_name, t.points from public._league_table(w.league_id, w.yr, null) t where t.rank = 2 order by lower(t.display_name) limit 1) nxt on true
  )
  select t.token, t.platform, m.game_key, m.title, m.body from msg m join public.push_tokens t on t.user_id = m.user_id;
  -- the race garage's reminder and result (garage.sql, which runs after this file)
  if to_regprocedure('public._garage_push_targets()') is not null then
    begin return query select * from public._garage_push_targets(); exception when others then raise warning 'garage notifications: %', sqlerrm; end;
  end if;
end $$;
revoke all on function public.set_league_push(boolean), public.league_push_on(), public.league_push_targets(), public._games_scored() from public, anon, authenticated;
grant execute on function public.set_league_push(boolean), public.league_push_on() to authenticated;
grant execute on function public.league_push_targets() to service_role;

-- every 10 minutes, but only calls the push function when a race was scored in the window or a race garage locks soon or locked lately (garage.sql), between 12:00 and 03:00 UTC (no middle-of-the-night pushes in the Americas)
do $$ begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'league-results';
  perform cron.schedule('league-results', '*/10 0-2,12-23 * * *', $cron$
    select net.http_post(url := 'https://hspehgxhksctfegcfgyv.supabase.co/functions/v1/push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', (select value from private.config where key = 'push_secret')),
      body := '{"leagues": true}'::jsonb)
    where exists (select 1 from public.games where scored_at between now() - interval '36 hours' and now() - interval '10 minutes')
      or exists (select 1 from public.garage_events where lock_at between now() - interval '10 days' and now() + interval '3 hours')
  $cron$);
exception when others then raise notice 'pg_cron not set up (%): enable the pg_cron extension in Database > Extensions, then run this again', sqlerrm;
end $$;
