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
