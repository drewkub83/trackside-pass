-- ---------------------------------------------------------------- the garage (Dec 24 2026; design: docs/garage-design.md)
-- The fantasy garage, one per person and season, and its head to head inside the leagues of leagues.sql. HIDDEN: only testers
-- (public.league_testers) can use it until private.config has garage_open = '1'. Everything goes through the functions below; no table
-- is readable or writable by the app. Safe to run again. Run it AFTER leagues.sql and blocks.sql. The same block is in schema.sql.
-- The season 'replay-2026' plays real 2026 races again. A replay has no race starts to lock at, so a matchup locks when its player runs it,
-- and an opponent's starters show only to someone who has run that matchup too.
-- shortcut: no lock by race start and no pushes, until the 2027 season is loaded (step 5 of the plan).
--
--   Load or refresh a season (owner, SQL Editor): select net.http_get('https://tracksidepass.com/data/garage-beta.json');  then, a few seconds later,
--     select public._garage_load('replay-2026', (select content::jsonb from net._http_response where id = THE_NUMBER_IT_GAVE));
--   Open to all: insert into private.config values ('garage_open', '1') on conflict (key) do update set value = '1';

create table if not exists public.garage_drivers (
  season text not null, id text not null, name text not null, home text not null, price int not null check (price > 0),
  primary key (season, id)
);
create table if not exists public.garage_matchups (
  season text not null, n int not null, d_from date not null, d_to date not null, avg int not null,   -- avg: the average garage's score
  primary key (season, n)
);
create table if not exists public.garage_races (
  season text not null, id text not null, matchup int not null, d date not null, cars int not null check (cars >= 8),
  primary key (season, id), foreign key (season, matchup) references public.garage_matchups(season, n)
);
create table if not exists public.garage_results (
  season text not null, race text not null, driver text not null, pos int not null check (pos >= 1),
  primary key (season, race, driver),
  foreign key (season, race) references public.garage_races(season, id), foreign key (season, driver) references public.garage_drivers(season, id)
);
create table if not exists public.garages (
  user_id uuid not null references auth.users(id) on delete cascade, season text not null,
  swaps int not null default 0 check (swaps between 0 and 6), made_at timestamptz not null default now(),
  primary key (user_id, season)
);
create table if not exists public.garage_slots (
  user_id uuid not null, season text not null, driver text not null, paid int not null, place int not null check (place between 1 and 8),
  primary key (user_id, season, driver), unique (user_id, season, place),
  foreign key (user_id, season) references public.garages(user_id, season) on delete cascade,
  foreign key (season, driver) references public.garage_drivers(season, id)
);
alter table public.garage_slots drop constraint if exists garage_slots_place_check, add constraint garage_slots_place_check check (place between 1 and 8);   -- it was seven until Dec 28 2026
create table if not exists public.garage_starts (
  user_id uuid not null, season text not null, matchup int not null, driver text not null, race text not null,
  primary key (user_id, season, matchup, driver),   -- a driver starts once per matchup
  foreign key (user_id, season) references public.garages(user_id, season) on delete cascade,
  foreign key (season, race, driver) references public.garage_results(season, race, driver)
);
create table if not exists public.garage_runs (   -- a matchup its player has run: locked for good, with its score
  user_id uuid not null, season text not null, matchup int not null, score int not null, run_at timestamptz not null default now(),
  primary key (user_id, season, matchup),
  foreign key (user_id, season) references public.garages(user_id, season) on delete cascade,
  foreign key (season, matchup) references public.garage_matchups(season, n)
);
create table if not exists public.league_matchups (   -- who met whom, kept from the moment one of them has run, so that someone joining later cannot change it
  league_id uuid not null references public.leagues(id) on delete cascade, season text not null, matchup int not null,
  a uuid not null references auth.users(id) on delete cascade, b uuid not null references auth.users(id) on delete cascade,
  primary key (league_id, season, matchup, a), check (a < b)
);
do $$ declare t text; begin
  foreach t in array array['garage_drivers','garage_matchups','garage_races','garage_results','garages','garage_slots','garage_starts','garage_runs','league_matchups'] loop
    execute format('alter table public.%I enable row level security', t);   -- no policies on purpose
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

create or replace function public._garage_can(uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from private.config where key = 'garage_open' and value = '1') or exists (select 1 from public.league_testers where user_id = uid)
$$;
create or replace function public._garage_season() returns text language sql stable security definer set search_path = public as $$
  select coalesce((select value from private.config where key = 'garage_season'), 'replay-2026')
$$;

-- the file of tools/garage_beta.py into the tables (owner only)
create or replace function public._garage_load(p_season text, j jsonb) returns text language plpgsql security definer set search_path = public as $$
begin
  insert into public.garage_drivers select p_season, d->>0, d->>1, d->>2, (d->>3)::int from jsonb_array_elements(j->'drivers') d
    on conflict (season, id) do update set name = excluded.name, home = excluded.home, price = excluded.price;
  insert into public.garage_matchups select p_season, n - 1, (m->>'from')::date, (m->>'to')::date, (select round(sum(v::numeric)) from jsonb_each_text(m->'avg') x(k, v))
    from jsonb_array_elements(j->'matchups') with ordinality z(m, n)
    on conflict (season, n) do update set d_from = excluded.d_from, d_to = excluded.d_to, avg = excluded.avg;
  insert into public.garage_races select p_season, r->>'id', m.n, (r->>'d')::date, (r->>'cars')::int from jsonb_array_elements(j->'races') r
    join public.garage_matchups m on m.season = p_season and (r->>'d')::date between m.d_from and m.d_to
    on conflict (season, id) do update set matchup = excluded.matchup, d = excluded.d, cars = excluded.cars;
  insert into public.garage_results select p_season, r->>'id', j->'drivers'->(i::int)->>0, (f->>0)::int
    from jsonb_array_elements(j->'races') r, jsonb_array_elements(r->'r') f, jsonb_array_elements_text(f->1) i
    on conflict (season, race, driver) do update set pos = excluded.pos;
  return (select count(*) from public.garage_drivers where season = p_season) || ' drivers, ' || (select count(*) from public.garage_races where season = p_season) || ' races, '
      || (select count(*) from public.garage_results where season = p_season) || ' results';
end $$;

-- who may play, once per call: signed in, has a name, is a tester (or the garage is open)
create or replace function public._garage_uid() returns uuid language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not public._garage_can(uid) then raise exception 'The garage is not open yet' using errcode = '42501'; end if;
  if not exists (select 1 from public.profiles where id = uid) then raise exception 'Choose your name first' using errcode = '22023'; end if;
  return uid;
end $$;

-- the rules of a garage, whatever changed it: eight drivers, $120, two per home series
create or replace function public._garage_check(uid uuid, p_season text) returns void language plpgsql stable security definer set search_path = public as $$
begin
  if (select count(*) from public.garage_slots where user_id = uid and season = p_season) <> 8 then raise exception 'A garage has eight drivers' using errcode = '22023'; end if;
  if (select sum(paid) from public.garage_slots where user_id = uid and season = p_season) > 120 then raise exception 'That is over your $120' using errcode = '22023'; end if;
  if exists (select 1 from public.garage_slots s join public.garage_drivers d on d.season = s.season and d.id = s.driver where s.user_id = uid and s.season = p_season group by d.home having count(*) > 2)
    then raise exception 'At most two drivers from one series' using errcode = '22023'; end if;
end $$;

create or replace function public._garage_state(uid uuid, s text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('season', s, 'swaps', g.swaps,
    'got', (select jsonb_agg(jsonb_build_array(driver, paid) order by place) from public.garage_slots where user_id = uid and season = s),
    'starts', coalesce((select jsonb_object_agg(matchup, x) from (select matchup, jsonb_object_agg(driver, race) x from public.garage_starts where user_id = uid and season = s group by matchup) q), '{}'::jsonb),
    'run', coalesce((select jsonb_agg(matchup order by matchup) from public.garage_runs where user_id = uid and season = s), '[]'::jsonb))
  from public.garages g where g.user_id = uid and g.season = s
$$;
create or replace function public.garage_view() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := public._garage_uid();
begin return public._garage_state(uid, public._garage_season()); end $$;   -- null: no garage yet

create or replace function public.garage_save(p_drivers text[]) returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := public._garage_uid(); s text := public._garage_season();
begin
  if cardinality(p_drivers) is distinct from 8 or (select count(distinct x) from unnest(p_drivers) x) <> 8 then raise exception 'A garage has eight drivers' using errcode = '22023'; end if;
  -- a replay garage from the time of seven places is built again, and its scores go
  if s like 'replay-%' and (select count(*) from public.garage_slots where user_id = uid and season = s) not in (0, 8) then
    delete from public.league_matchups where season = s and uid in (a, b); delete from public.garages where user_id = uid and season = s; end if;
  insert into public.garages(user_id, season) values (uid, s) on conflict do nothing;
  if not found then raise exception 'You already have a garage' using errcode = '22023'; end if;
  insert into public.garage_slots select uid, s, d.id, d.price, x.n from unnest(p_drivers) with ordinality x(id, n) join public.garage_drivers d on d.season = s and d.id = x.id;
  perform public._garage_check(uid, s);
  return public._garage_state(uid, s);
end $$;

create or replace function public.garage_swap(p_out text, p_in text) returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := public._garage_uid(); s text := public._garage_season(); g public.garages; pr int;
begin
  select * into g from public.garages where user_id = uid and season = s for update;
  if g.user_id is null then raise exception 'Build your garage first' using errcode = '22023'; end if;
  if g.swaps >= 6 then raise exception 'You have used your six swaps' using errcode = '22023'; end if;
  select price into pr from public.garage_drivers where season = s and id = p_in;
  if pr is null or exists (select 1 from public.garage_slots where user_id = uid and season = s and driver = p_in) then raise exception 'That driver cannot come in' using errcode = '22023'; end if;
  update public.garage_slots set driver = p_in, paid = pr where user_id = uid and season = s and driver = p_out;
  if not found then raise exception 'That driver is not in your garage' using errcode = '22023'; end if;
  perform public._garage_check(uid, s);
  update public.garages set swaps = swaps + 1 where user_id = uid and season = s;
  delete from public.garage_starts t where t.user_id = uid and t.season = s and t.driver = p_out
    and not exists (select 1 from public.garage_runs r where r.user_id = uid and r.season = s and r.matchup = t.matchup);
  return public._garage_state(uid, s);
end $$;

-- the starters of the matchup you are in ({driver: race}); p_run locks it and scores it
create or replace function public.garage_starters(p_matchup int, p_starts jsonb, p_run boolean default false) returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := public._garage_uid(); s text := public._garage_season(); n int;
begin
  perform 1 from public.garages where user_id = uid and season = s for update;
  if not found then raise exception 'Build your garage first' using errcode = '22023'; end if;
  if p_matchup is distinct from (select count(*)::int from public.garage_runs where user_id = uid and season = s) or not exists (select 1 from public.garage_matchups where season = s and garage_matchups.n = p_matchup)
    then raise exception 'That matchup is locked' using errcode = '22023'; end if;
  if jsonb_typeof(p_starts) is distinct from 'object' then raise exception 'Pick up to five starters' using errcode = '22023'; end if;
  select count(*) into n from jsonb_each_text(p_starts); if n not between 1 and 5 then raise exception 'Pick up to five starters' using errcode = '22023'; end if;
  delete from public.garage_starts where user_id = uid and season = s and matchup = p_matchup;
  insert into public.garage_starts select uid, s, p_matchup, x.driver, x.race from jsonb_each_text(p_starts) x(driver, race)
    join public.garage_slots g on g.user_id = uid and g.season = s and g.driver = x.driver
    join public.garage_races r on r.season = s and r.id = x.race and r.matchup = p_matchup
    join public.garage_results e on e.season = s and e.race = x.race and e.driver = x.driver;
  if (select count(*) from public.garage_starts where user_id = uid and season = s and matchup = p_matchup) <> n then raise exception 'One of those drivers is not in that race' using errcode = '22023'; end if;
  if p_run then
    insert into public.garage_runs(user_id, season, matchup, score)
      select uid, s, p_matchup, sum(floor(100.0 * (r.cars - e.pos) / (r.cars - 1) + .5)) from public.garage_starts t
      join public.garage_races r on r.season = s and r.id = t.race join public.garage_results e on e.season = s and e.race = t.race and e.driver = t.driver
      where t.user_id = uid and t.season = s and t.matchup = p_matchup;
    -- in each league my opponent is now fixed (nobody to meet: nothing is kept, so someone who joins later can still be mine)
    insert into public.league_matchups select l.league_id, s, p_matchup, least(uid, o.opp), greatest(uid, o.opp) from public.league_members l
      cross join lateral public._garage_opponent(l.league_id, s, p_matchup, uid) o(opp)
      where l.user_id = uid and o.opp is not null
      on conflict do nothing;
  end if;
  return public._garage_state(uid, s);
end $$;

-- who uid meets in a league in one matchup: the kept pair (unless they left without running), else the rotation (circle method) among those not yet in one.
-- null: the average garage. Only members with a garage take part.
create or replace function public._garage_opponent(p_league uuid, s text, p_matchup int, uid uuid) returns uuid language plpgsql stable security definer set search_path = public as $$
declare ids uuid[]; o uuid; n int; me int; j int; k int;
begin
  select case when a = uid then b else a end into o from public.league_matchups where league_id = p_league and season = s and matchup = p_matchup and uid in (a, b);
  if o is not null then
    if public._league_member(p_league, o) or exists (select 1 from public.garage_runs r where r.user_id = o and r.season = s and r.matchup = p_matchup) then return o; end if;
    return null;
  end if;
  select array_agg(m.user_id order by m.joined_at, m.user_id) into ids from public.league_members m join public.garages g on g.user_id = m.user_id and g.season = s
    where m.league_id = p_league and not exists (select 1 from public.league_matchups x where x.league_id = p_league and x.season = s and x.matchup = p_matchup and m.user_id in (x.a, x.b));
  n := coalesce(cardinality(ids), 0); me := array_position(ids, uid) - 1; if me is null or n < 2 then return null; end if;
  if n % 2 = 1 then n := n + 1; end if;   -- the odd place at the end is the average garage
  k := n - 1;
  if me = k then for j in 0..k - 1 loop if (2 * j - p_matchup) % k = 0 then return ids[j + 1]; end if; end loop; return null; end if;
  j := (((p_matchup - me) % k) + k) % k; if j = me then j := k; end if;
  return ids[j + 1];   -- past the end of the list: null, the average garage
end $$;

-- one league: every match in p_matchup (default: the one I am in; opp is my own opponent) and the table. Nobody sees another's starters or score of a matchup they have not run themselves.
create or replace function public.garage_league(p_league uuid, p_matchup int default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := public._garage_uid(); s text := public._garage_season(); l public.leagues; mine int; m int; opp uuid; last int; tbl jsonb; games jsonb;
begin
  if not public._league_member(p_league, uid) then raise exception 'You are not in that league' using errcode = '42501'; end if;
  select * into l from public.leagues where id = p_league; select count(*) into mine from public.garage_runs where user_id = uid and season = s; select max(n) into last from public.garage_matchups where season = s;
  m := least(greatest(coalesce(p_matchup, mine), 0), last); opp := public._garage_opponent(p_league, s, m, uid); if opp is not null and public._blocked(uid, opp) then opp := null; end if;
  with who as (select x.user_id, p.display_name, exists (select 1 from public.garages g where g.user_id = x.user_id and g.season = s) as has
                 from public.league_members x join public.profiles p on p.id = x.user_id where x.league_id = p_league and not public._blocked(uid, x.user_id)),
  games as (select w.user_id, r.score, case when o.opp is null then mm.avg else ro.score end as other from who w join public.garage_runs r on r.user_id = w.user_id and r.season = s
              join public.garage_matchups mm on mm.season = s and mm.n = r.matchup cross join lateral public._garage_opponent(p_league, s, r.matchup, w.user_id) o(opp)
              left join public.garage_runs ro on ro.user_id = o.opp and ro.season = s and ro.matchup = r.matchup
              where r.matchup < mine),
  tot as (select w.*, count(g.other) filter (where g.score > g.other) as won, count(g.other) filter (where g.score < g.other) as lost, count(g.other) filter (where g.score = g.other) as drawn, coalesce(sum(g.score), 0) as points
            from who w left join games g on g.user_id = w.user_id group by w.user_id, w.display_name, w.has)
  select jsonb_agg(jsonb_build_object('user_id', user_id, 'name', display_name, 'has', has, 'won', won, 'lost', lost, 'drawn', drawn, 'points', points, 'is_me', user_id = uid)
           order by points desc, won * 2 + drawn desc, lower(display_name)) into tbl from tot;   -- the season's points decide a league (owner, Dec 28 2026)
  -- mine, then the others, each pair once. b null: the average garage. A match with somebody I blocked, or who blocked me, is left out
  with meet as (select x.user_id as a, o.opp as b from public.league_members x join public.garages g on g.user_id = x.user_id and g.season = s
      cross join lateral public._garage_opponent(p_league, s, m, x.user_id) o(opp) where x.league_id = p_league),
  pair as (select uid as a, opp as b where exists (select 1 from meet where a = uid) union all
    select a, b from meet where a <> uid and b is distinct from uid and (b is null or a < b or not exists (select 1 from meet y where y.a = meet.b))
      and not public._blocked(uid, a) and (b is null or not public._blocked(uid, b))),
  side as (select p.id, jsonb_build_object('name', p.display_name, 'is_me', p.id = uid, 'run', r.user_id is not null, 'starts', case when mine > m and r.user_id is not null then
        (select jsonb_object_agg(t.driver, t.race) from public.garage_starts t where t.user_id = p.id and t.season = s and t.matchup = m) end) as j
      from public.profiles p left join public.garage_runs r on r.user_id = p.id and r.season = s and r.matchup = m where p.id in (select a from pair union select b from pair))
  select jsonb_agg(jsonb_build_object('a', x.j, 'b', y.j) order by lower(x.j->>'name')) into games from pair join side x on x.id = pair.a left join side y on y.id = pair.b;
  return jsonb_build_object('id', l.id, 'name', l.name, 'code', l.code, 'matchup', m, 'mine', mine, 'table', coalesce(tbl, '[]'::jsonb), 'games', games,
    'opp', (select jsonb_build_object('user_id', p.id, 'name', p.display_name,
        'run', exists (select 1 from public.garage_runs r where r.user_id = opp and r.season = s and r.matchup = m),
        'starts', case when mine > m then (select jsonb_object_agg(t.driver, t.race) from public.garage_starts t where t.user_id = opp and t.season = s and t.matchup = m
                    and exists (select 1 from public.garage_runs r where r.user_id = opp and r.season = s and r.matchup = m)) end) from public.profiles p where p.id = opp));
end $$;

-- only while a season is a replay: throw the garage away and start again (finished pairs of mine go too)
create or replace function public.garage_reset() returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := public._garage_uid(); s text := public._garage_season();
begin
  if s not like 'replay-%' then raise exception 'A season cannot be started over' using errcode = '42501'; end if;
  delete from public.league_matchups where season = s and uid in (a, b);
  delete from public.garages where user_id = uid and season = s;
end $$;

revoke all on function public._garage_can(uuid), public._garage_season(), public._garage_load(text, jsonb), public._garage_uid(), public._garage_check(uuid, text), public._garage_state(uuid, text),
  public._garage_opponent(uuid, text, int, uuid), public.garage_view(), public.garage_save(text[]), public.garage_swap(text, text), public.garage_starters(int, jsonb, boolean),
  public.garage_league(uuid, int), public.garage_reset() from public, anon, authenticated;
grant execute on function public.garage_view(), public.garage_save(text[]), public.garage_swap(text, text), public.garage_starters(int, jsonb, boolean),
  public.garage_league(uuid, int), public.garage_reset() to authenticated;

-- ---------------------------------------------------------------- the Rolex 24 garage (Dec 26 2026; design: docs/garage-design.md)
-- One race, seven drivers for $100, one per car, changed freely until the green flag. The field and its result are the file data/rolex-garage.json,
-- which tools/sync_games.mjs copies here; the app works the scores out from the same file, so the server only checks a garage, locks it and hides it.
-- HIDDEN: testers only until private.config has event_open = '1'. lock_at null is a replay: a garage locks when its player runs the race.
--   Open to all: insert into private.config values ('event_open', '1') on conflict (key) do update set value = '1';   (leagues need leagues_open too)
create table if not exists public.garage_events (id text primary key, lock_at timestamptz, data jsonb not null, updated_at timestamptz not null default now());
create table if not exists public.garage_event_picks (
  event text not null references public.garage_events(id), user_id uuid not null references auth.users(id) on delete cascade,
  drivers text[] not null check (cardinality(drivers) = 7), run boolean not null default false, saved_at timestamptz not null default now(),
  primary key (event, user_id)
);
alter table public.garage_events enable row level security; alter table public.garage_event_picks enable row level security;   -- no policies on purpose
revoke all on public.garage_events, public.garage_event_picks from anon, authenticated;

-- p_key: the switch in private.config that opens it to everybody
create or replace function public._open_uid(p_key text) returns uuid language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not exists (select 1 from private.config where key = p_key and value = '1') and not exists (select 1 from public.league_testers where user_id = uid)
    then raise exception 'The garage is not open yet' using errcode = '42501'; end if;
  if not exists (select 1 from public.profiles where id = uid) then raise exception 'Choose your name first' using errcode = '22023'; end if;
  return uid;
end $$;
create or replace function public._event_uid() returns uuid language sql stable security definer set search_path = public as $$ select public._open_uid('event_open') $$;
create or replace function public._event_state(uid uuid, p_event text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('lock', e.lock_at, 'locked', case when e.lock_at is null then coalesce(p.run, false) else now() >= e.lock_at end, 'drivers', to_jsonb(p.drivers))
  from public.garage_events e left join public.garage_event_picks p on p.event = e.id and p.user_id = uid where e.id = p_event
$$;
create or replace function public.event_view(p_event text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := public._event_uid();
begin return public._event_state(uid, p_event); end $$;

create or replace function public.event_save(p_event text, p_drivers text[], p_run boolean default false) returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := public._event_uid(); e public.garage_events; n int; cars int; cost int;
begin
  select * into e from public.garage_events where id = p_event;
  if e.id is null then raise exception 'That race is not open' using errcode = '22023'; end if;
  if e.lock_at is not null and clock_timestamp() >= e.lock_at then raise exception 'The race has started, so garages are locked' using errcode = '22023'; end if;
  if cardinality(p_drivers) is distinct from 7 then raise exception 'A garage has seven drivers' using errcode = '22023'; end if;
  select count(*), count(distinct d->>4), sum((d->>3)::int) into n, cars, cost from jsonb_array_elements(e.data->'drivers') d where d->>0 = any(p_drivers) and (d->>4)::int >= 0;
  if n <> 7 then raise exception 'One of those drivers is not in the race' using errcode = '22023'; end if;
  if cars <> 7 then raise exception 'Only one driver from each car' using errcode = '22023'; end if;
  if cost > 100 then raise exception 'That is over your $100' using errcode = '22023'; end if;
  insert into public.garage_event_picks(event, user_id, drivers, run) values (p_event, uid, p_drivers, p_run and e.lock_at is null)
    on conflict (event, user_id) do update set drivers = excluded.drivers, run = excluded.run, saved_at = now() where not garage_event_picks.run or e.lock_at is not null;
  if not found then raise exception 'You have run this race, so your garage is locked' using errcode = '22023'; end if;
  return public._event_state(uid, p_event);
end $$;

-- one league: who has a garage, and their seven once the race has started (in a replay: once both have run it)
create or replace function public.event_league(p_league uuid, p_event text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := public._event_uid(); e public.garage_events; l public.leagues; mine boolean;
begin
  if not public._league_member(p_league, uid) then raise exception 'You are not in that league' using errcode = '42501'; end if;
  select * into l from public.leagues where id = p_league; select * into e from public.garage_events where id = p_event;
  if e.id is null then raise exception 'That race is not open' using errcode = '22023'; end if;
  mine := (public._event_state(uid, p_event)->>'locked')::boolean;
  return jsonb_build_object('id', l.id, 'name', l.name, 'code', l.code, 'locked', mine, 'table', (
    select jsonb_agg(jsonb_build_object('name', p.display_name, 'is_me', m.user_id = uid, 'has', k.user_id is not null,
        'drivers', case when m.user_id = uid or (mine and (e.lock_at is not null or k.run)) then to_jsonb(k.drivers) end) order by lower(p.display_name))
      from public.league_members m join public.profiles p on p.id = m.user_id left join public.garage_event_picks k on k.user_id = m.user_id and k.event = p_event
      where m.league_id = p_league and not public._blocked(uid, m.user_id)));
end $$;
-- the score rule of grScore() in js/garage.js: change both
create or replace function public._gr_score(pos bigint, cars bigint) returns int language sql immutable set search_path = public as $$ select floor(100.0 * (cars - pos) / greatest(cars - 1, 1) + .5)::int $$;
-- The public table (Dec 29 2026): everybody whose account is public, and me, by the best five of the seven (500 at most, like a matchup). Empty until the race is
-- locked and has an order. The first 100, and the 40 places either side of mine (the app opens there). A provisional order can hold only the first places, so there a class is as big as its entry list.
create or replace function public.event_public(p_event text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := public._event_uid(); e public.garage_events; mine boolean; everybody int := 0; tbl jsonb;
begin
  select * into e from public.garage_events where id = p_event;
  if e.id is null then raise exception 'That race is not open' using errcode = '22023'; end if;
  mine := (public._event_state(uid, p_event)->>'locked')::boolean;
  if mine and jsonb_typeof(e.data->'order') = 'object' then
    with car as (select d->>0 as driver, (d->>4)::int as car from jsonb_array_elements(e.data->'drivers') d),
    place as (select o.v::int as car, public._gr_score(o.pos, case when e.data->>'state' = 'provisional' then (select count(*) from jsonb_array_elements(e.data->'cars') x where x->>2 = c.key) else jsonb_array_length(c.value) end) as pts
      from jsonb_each(e.data->'order') c, jsonb_array_elements_text(c.value) with ordinality o(v, pos)),
    pool as (select k.user_id, k.drivers, p.display_name from public.garage_event_picks k join public.profiles p on p.id = k.user_id
      where k.event = p_event and (e.lock_at is not null or k.run) and (p.show_global or p.id = uid) and not public._blocked(uid, p.id)),
    score as (select pool.user_id, coalesce(place.pts, 0) as pts, row_number() over (partition by pool.user_id order by coalesce(place.pts, 0) desc) as k
      from pool cross join unnest(pool.drivers) x(driver) left join car on car.driver = x.driver left join place on place.car = car.car),
    ranked as (select pool.*, t.pts, rank() over (order by t.pts desc) as rank, row_number() over (order by t.pts desc, lower(pool.display_name)) as line
      from pool join (select user_id, sum(pts)::int as pts from score where k <= 5 group by user_id) t on t.user_id = pool.user_id)
    select (select count(*) from ranked), jsonb_agg(jsonb_build_object('rank', rank, 'user_id', user_id, 'name', display_name, 'has', true, 'is_me', user_id = uid, 'pts', pts, 'drivers', to_jsonb(drivers)) order by line)
      into everybody, tbl from ranked where line <= 100 or abs(line - (select line from ranked where user_id = uid)) <= 40;
  end if;
  return jsonb_build_object('id', 'all', 'name', 'Everyone', 'locked', mine, 'n', everybody, 'table', coalesce(tbl, '[]'::jsonb));
end $$;

create or replace function public.event_reset(p_event text) returns void language plpgsql security definer set search_path = public as $$   -- a replay only
declare uid uuid := public._event_uid();
begin delete from public.garage_event_picks k using public.garage_events e where e.id = k.event and e.lock_at is null and k.event = p_event and k.user_id = uid; end $$;

revoke all on function public._open_uid(text), public._event_uid(), public._event_state(uuid, text), public.event_view(text), public.event_save(text, text[], boolean), public.event_league(uuid, text), public._gr_score(bigint, bigint), public.event_public(text), public.event_reset(text) from public, anon, authenticated;
grant execute on function public.event_view(text), public.event_save(text, text[], boolean), public.event_league(uuid, text), public.event_public(text), public.event_reset(text) to authenticated;

-- Notifications of the race garage (Dec 27 2026, owner: a reminder and the result, nothing else), sent by the league-results timer through league_push_targets() in
-- leagues.sql, with the same off switch (profiles.league_push). Once per person, race and lock time, for members of a league with someone else in it:
--   lock     from 3 hours before the lock, only to those without seven drivers who are in the race
--   result   once the order is official and the race is locked, only to those with a garage: the league where they meet the most others
create table if not exists public.garage_push_sent (
  event text not null, user_id uuid not null references auth.users(id) on delete cascade, lock_at timestamptz not null, kind text not null, sent_at timestamptz not null default now(),
  primary key (event, user_id, lock_at, kind)
);
alter table public.garage_push_sent enable row level security;   -- no policies on purpose
revoke all on public.garage_push_sent from anon, authenticated;

create or replace function public._garage_push_targets() returns table (token text, platform text, game_key text, title text, body text)
language sql security definer set search_path = public as $$
  with ev as (
    select e.id, e.lock_at, e.data, e.data->>'name' as race, case when now() < e.lock_at then 'lock' else 'result' end as kind from public.garage_events e
    where e.lock_at between now() - interval '10 days' and now() + interval '3 hours' and (now() < e.lock_at or e.data->>'state' = 'official')
  ), car as (
    select ev.id as event, d->>0 as driver, (d->>4)::int as car from ev, jsonb_array_elements(ev.data->'drivers') d
  ), place as (
    select ev.id as event, o.v::int as car, o.pos, jsonb_array_length(c.value) as cars from ev, jsonb_each(case jsonb_typeof(ev.data->'order') when 'object' then ev.data->'order' else '{}' end) c, jsonb_array_elements_text(c.value) with ordinality o(v, pos) where ev.kind = 'result'
  ), garage as (
    select k.event, k.user_id, count(distinct car.car) filter (where car.car >= 0) as racing, coalesce(sum(public._gr_score(place.pos, place.cars)), 0)::int as pts
    from ev join public.garage_event_picks k on k.event = ev.id cross join unnest(k.drivers) x(driver)
    left join car on car.event = k.event and car.driver = x.driver left join place on place.event = k.event and place.car = car.car
    group by k.event, k.user_id
  ), who as (
    select ev.id as event, ev.kind, ev.lock_at, ev.race, p.id as user_id from ev join public.profiles p on p.league_push
    where exists (select 1 from public.push_tokens t where t.user_id = p.id)
      and (exists (select 1 from private.config where key = 'event_open' and value = '1') or exists (select 1 from public.league_testers x where x.user_id = p.id))
      and exists (select 1 from public.league_members a join public.league_members b on b.league_id = a.league_id and b.user_id <> a.user_id where a.user_id = p.id)
      and not exists (select 1 from public.garage_push_sent s where s.event = ev.id and s.user_id = p.id and s.lock_at = ev.lock_at and s.kind = ev.kind)
  ), mem as materialized (   -- every garage in every league it is in: met by league below, never everybody against everybody
    select g.event, g.user_id, g.pts, m.league_id, l.name as league, l.created_at, p.display_name
    from garage g join public.league_members m on m.user_id = g.user_id join public.leagues l on l.id = m.league_id join public.profiles p on p.id = g.user_id
  ), res as (
    select distinct on (w.event, w.user_id) w.event, w.user_id, a.league, a.pts, count(*) as n, count(*) filter (where o.pts > a.pts) as above, max(o.pts) as best,
      (array_agg(o.display_name order by o.pts desc, lower(o.display_name)))[1] as name
    from who w join mem a on a.event = w.event and a.user_id = w.user_id join mem o on o.event = a.event and o.league_id = a.league_id and o.user_id <> a.user_id
    where w.kind = 'result' and not public._blocked(a.user_id, o.user_id)
    group by w.event, w.user_id, a.league_id, a.league, a.pts, a.created_at
    order by w.event, w.user_id, count(*) desc, a.created_at
  ), msg as (
    select w.event, w.user_id, w.lock_at, w.kind, w.race || ' garages lock soon' as title,
      case when g.user_id is null then 'You have not picked your drivers yet.' else 'A driver of yours is no longer in the race.' end || ' Pick your seven '
        || case round(extract(epoch from w.lock_at - now()) / 3600) when 0 then 'now, it locks in less than an hour.' when 1 then 'in the next hour.' else 'in the next ' || round(extract(epoch from w.lock_at - now()) / 3600) || ' hours.' end as body
    from who w left join garage g on g.event = w.event and g.user_id = w.user_id where w.kind = 'lock' and coalesce(g.racing, 0) < 7
    union all
    select w.event, w.user_id, w.lock_at, w.kind, 'Your ' || w.race || ' result',
      case when r.n = 1 then case when r.pts > r.best then 'You beat ' when r.pts < r.best then 'You lost to ' else 'A draw with ' end || r.name || ', ' || r.pts || ' to ' || r.best || ', in ' || r.league || '.'
        when r.pts > r.best then 'You won ' || r.league || ' with ' || r.pts || ', ' || (r.pts - r.best) || ' ahead of ' || r.name || '.'
        when r.pts = r.best then 'You are level with ' || r.name || ' at the top of ' || r.league || ' with ' || r.pts || '.'
        else 'You are ' || to_char(r.above + 1, 'FM999th') || ' of ' || (r.n + 1) || ' in ' || r.league || ' with ' || r.pts || ', ' || (r.best - r.pts) || ' behind ' || r.name || '.' end
    from who w join res r on r.event = w.event and r.user_id = w.user_id where w.kind = 'result'
  ), batch as (   -- 300 people a call: an answer holds 1,000 rows at most and the function sends one by one; the timer brings the next ones 10 minutes later
    select * from msg order by user_id limit 300
  ), claimed as (
    insert into public.garage_push_sent(event, user_id, lock_at, kind) select m.event, m.user_id, m.lock_at, m.kind from batch m on conflict do nothing returning event, user_id
  )
  select t.token, t.platform, 'garage:' || m.event || ':' || m.kind, m.title, m.body from batch m join claimed c on c.event = m.event and c.user_id = m.user_id join public.push_tokens t on t.user_id = m.user_id
$$;
revoke all on function public._garage_push_targets() from public, anon, authenticated;
grant execute on function public._garage_push_targets() to service_role;

-- ---------------------------------------------------------------- picking the season garage (Dec 29 2026; design: docs/garage-design.md, step 3)
-- Eight drivers for the season '2027', kept in garages and garage_slots like any season's garage, saved as often as wanted until lock_at (Mar 1 2027).
-- Drivers and prices are data/garage-2027.json, which tools/sync_games.mjs hands to _season_load(). A price or home series, once here, is never changed by it.
-- HIDDEN: testers only until private.config has season_open = '1'.
--   Open to all: insert into private.config values ('season_open', '1') on conflict (key) do update set value = '1';   and SN_OPEN in js/rolex.js
create table if not exists public.garage_seasons (season text primary key, lock_at timestamptz not null);
alter table public.garage_seasons enable row level security;   -- no policies on purpose
revoke all on public.garage_seasons from anon, authenticated;
alter table public.garage_seasons add column if not exists crews jsonb not null default '[]';   -- who shares a car: one driver per car when picking (owner, Dec 31 2026)
alter table public.garage_drivers add column if not exists gone boolean not null default false;   -- has no seat any more: stays where he is, nobody can pick him

create or replace function public._season_load(j jsonb) returns text language plpgsql security definer set search_path = public as $$
begin
  if coalesce(j->>'id', '') !~ '^20[0-9]{2}$' then raise exception 'not a season' using errcode = '22023'; end if;
  insert into public.garage_seasons(season, lock_at, crews) values (j->>'id', (j->>'lock')::timestamptz, coalesce(j->'crews', '[]')) on conflict (season) do update set lock_at = excluded.lock_at, crews = excluded.crews;
  insert into public.garage_drivers(season, id, name, home, price, gone) select j->>'id', d->>0, d->>1, d->>2, (d->>3)::int, j->'gone' ? (d->>0) from jsonb_array_elements(j->'drivers') d
    on conflict (season, id) do update set name = excluded.name, gone = excluded.gone;
  return (select count(*) from public.garage_drivers where season = j->>'id' and not gone) || ' drivers';
end $$;

create or replace function public._season_state(uid uuid, p_season text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('lock', s.lock_at, 'locked', now() >= s.lock_at,
    'drivers', (select jsonb_agg(driver order by place) from public.garage_slots where user_id = uid and season = s.season))
  from public.garage_seasons s where s.season = p_season
$$;
create or replace function public.season_view(p_season text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := public._open_uid('season_open');
begin return public._season_state(uid, p_season); end $$;

create or replace function public.season_save(p_season text, p_drivers text[]) returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := public._open_uid('season_open'); lk timestamptz;
begin
  select lock_at into lk from public.garage_seasons where season = p_season;
  if lk is null then raise exception 'That season is not open' using errcode = '22023'; end if;
  if clock_timestamp() >= lk then raise exception 'The season has started, so garages are locked' using errcode = '22023'; end if;
  if cardinality(p_drivers) is distinct from 8 or (select count(distinct x) from unnest(p_drivers) x) <> 8 then raise exception 'A garage has eight drivers' using errcode = '22023'; end if;
  if (select count(*) from public.garage_drivers where season = p_season and id = any(p_drivers) and not gone) <> 8 then raise exception 'One of those drivers has no seat this season' using errcode = '22023'; end if;
  -- here and not in _garage_check(): drivers who come together after the season has started may both stay
  if exists (select 1 from public.garage_seasons s, jsonb_array_elements(s.crews) c where s.season = p_season and (select count(*) from jsonb_array_elements_text(c) x where x = any(p_drivers)) > 1)
    then raise exception 'Only one driver from each car' using errcode = '22023'; end if;
  insert into public.garages(user_id, season) values (uid, p_season) on conflict do nothing;
  perform 1 from public.garages where user_id = uid and season = p_season for update;   -- two phones at once: one after the other
  delete from public.garage_slots where user_id = uid and season = p_season;
  insert into public.garage_slots select uid, p_season, d.id, d.price, x.n from unnest(p_drivers) with ordinality x(id, n) join public.garage_drivers d on d.season = p_season and d.id = x.id;
  perform public._garage_check(uid, p_season);
  return public._season_state(uid, p_season);
end $$;

revoke all on function public._season_load(jsonb), public._season_state(uuid, text), public.season_view(text), public.season_save(text, text[]) from public, anon, authenticated;
grant execute on function public.season_view(text), public.season_save(text, text[]) to authenticated;
grant execute on function public._season_load(jsonb) to service_role;
