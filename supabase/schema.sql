-- Trackside Pass accounts, picks and leaderboards (Supabase / Postgres).
-- Run once in the Supabase SQL editor (or paste in pieces); it is safe to run again (create ... if not exists / create or replace).
--
-- Design rules
--  * Nobody can write a pick, a score or a result directly: the tables have no insert/update policies for apps. Picks go through save_picks(),
--    which checks the lock, takes the time and the win chance from the SERVER, and keeps the banked chance when a pick is re-sent unchanged.
--  * `games` (entry list, win chances, session times, official result) is written only by tools/sync_games.py with the service-role key
--    (a GitHub Actions secret, never in the repo or the app).
--  * Scores are computed here from games.result with the same rules as js/app.js (5 / 2 points x sqrt(10/chance) clamped .5-3 x timing 1.25/1/.75).
--  * Email addresses live only in Supabase's own auth.users, which the app can never read. Public identity = display name + points.

---------------------------------------------------------------- games (written by the sync tool only)
create table if not exists public.games (
  game_key    text primary key,                  -- "cota|2026-10-23|f1"  (track | event start | series), same as the app's gameKey()
  track       text not null,
  series      text not null,
  event_start date not null,
  title       text not null,
  quali_start timestamptz,
  quali_end   timestamptz,
  race_start  timestamptz not null,
  entries     jsonb not null default '{}'::jsonb, -- {"Race": {"12": 34.6, "3": 24.0}}  class -> car number -> win chance %
  result      jsonb,                              -- {"Race": {"exact": ["3","16","12"], "podium": ["3","16","12"]}}  exact may hold nulls (unknown places)
  updated_at  timestamptz not null default now()
);
alter table public.games enable row level security;
drop policy if exists games_read on public.games;
create policy games_read on public.games for select to anon, authenticated using (true);

---------------------------------------------------------------- profiles
create table if not exists public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  display_name  text not null,
  show_global   boolean not null default true,    -- on the all-players leaderboard (friends always see you)
  created_at    timestamptz not null default now(),
  constraint display_name_shape check (display_name ~ '^[A-Za-z0-9][A-Za-z0-9 _.-]{1,18}[A-Za-z0-9]$')
);
create unique index if not exists profiles_name_ci on public.profiles (lower(display_name));
alter table public.profiles enable row level security;
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated using (id = auth.uid());   -- your own row only; other people's names come from the functions, which respect "not findable" and blocks
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
revoke insert, delete on public.profiles from anon, authenticated;
revoke update on public.profiles from anon, authenticated;
-- the picture: `avatar` is the chosen look (null = the first letter of the name, or 'livery:<id>' for a colour scheme); photo_v is set when a photo is uploaded
-- (a version number, the upload time in ms) -- the photo itself lives in the private `avatars` storage bucket (bottom of this file) and only you and your friends can read it
alter table public.profiles add column if not exists avatar text;
alter table public.profiles add column if not exists photo_v bigint;
alter table public.profiles drop constraint if exists avatar_shape;
alter table public.profiles add constraint avatar_shape check (avatar is null or avatar ~ '^livery:[a-z0-9]{1,16}$');
grant update (display_name, show_global, avatar, photo_v) on public.profiles to authenticated;

create table if not exists public.name_blocklist (word text primary key);
insert into public.name_blocklist(word) values ('fuck'),('shit'),('cunt'),('nigg'),('fagg'),('rape'),('nazi'),('hitler'),('admin'),('moderator'),('trackside'),('official') on conflict do nothing;
alter table public.name_blocklist enable row level security;   -- no policies: unreadable by the app

create or replace function public.name_ok(n text) returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.name_blocklist b where lower(n) like '%' || b.word || '%')   -- security definer: the app itself cannot read the blocklist
$$;

create or replace function public.profiles_guard() returns trigger language plpgsql as $$
begin
  if not public.name_ok(new.display_name) then raise exception 'That name is not allowed' using errcode = '22023'; end if;
  return new;
end $$;
drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before insert or update of display_name on public.profiles for each row execute function public.profiles_guard();

---------------------------------------------------------------- invite codes (separate table: codes must never be readable for other people)
create table if not exists public.invites (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code    text unique not null default upper(substr(md5(random()::text || gen_random_uuid()::text), 1, 8))
);
alter table public.invites enable row level security;
drop policy if exists invites_own on public.invites;
create policy invites_own on public.invites for select to authenticated using (user_id = auth.uid());

---------------------------------------------------------------- friendships
create table if not exists public.friendships (
  user_a uuid not null references auth.users(id) on delete cascade,
  user_b uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b)
);
create index if not exists friendships_b on public.friendships (user_b);
alter table public.friendships enable row level security;
drop policy if exists friendships_own on public.friendships;
create policy friendships_own on public.friendships for select to authenticated using (auth.uid() in (user_a, user_b));

---------------------------------------------------------------- picks (written only by save_picks)
create table if not exists public.picks (
  user_id   uuid not null references auth.users(id) on delete cascade,
  game_key  text not null references public.games(game_key) on delete cascade,
  cls       text not null,
  slot      smallint not null check (slot between 1 and 3),
  car       text not null,
  p         double precision not null,           -- win chance % banked when the pick was made (server's value)
  m         double precision not null,           -- timing multiplier banked when the pick was made
  picked_at timestamptz not null default now(),
  primary key (user_id, game_key, cls, slot),
  unique (user_id, game_key, cls, car)
);
create index if not exists picks_game on public.picks (game_key);
alter table public.picks enable row level security;
drop policy if exists picks_own on public.picks;
create policy picks_own on public.picks for select to authenticated using (user_id = auth.uid());
-- a friend's picks become visible once the race has started (never before: nobody can copy)
drop policy if exists picks_friends on public.picks;
create policy picks_friends on public.picks for select to authenticated using (
  exists (select 1 from public.games g where g.game_key = picks.game_key and now() >= g.race_start)
  and exists (select 1 from public.friendships f where (f.user_a = auth.uid() and f.user_b = picks.user_id) or (f.user_b = auth.uid() and f.user_a = picks.user_id))
);
revoke insert, update, delete on public.picks from anon, authenticated;

create table if not exists public.reports (
  id bigint generated always as identity primary key,
  reporter uuid not null references auth.users(id) on delete cascade,
  reported uuid not null references auth.users(id) on delete cascade,
  reason text not null check (char_length(reason) <= 300),
  created_at timestamptz not null default now()
);
alter table public.reports enable row level security;   -- write-only through report_user(); read in the Supabase dashboard

---------------------------------------------------------------- scoring (the same arithmetic as js/app.js: gameMult, gameExact, gameNear, gameScore)
create or replace function public.js_round(x double precision) returns integer language sql immutable as $$ select floor(x + 0.5)::integer $$;   -- Math.round
create or replace function public.mult(p double precision) returns double precision language sql immutable as $$
  select least(3, greatest(0.5, sqrt(10 / (case when p > 0 then p else 10 end))))
$$;

-- points and the most the pick could have scored, for one pick against one class result ({"exact":[..],"podium":[..]}); res may be null
create or replace function public.pick_score(p double precision, m double precision, slot integer, car text, res jsonb)
returns table (pts integer, mx integer, hit boolean) language plpgsql immutable as $$
declare ex integer := public.js_round(5 * public.mult(p) * m); ne integer := public.js_round(2 * public.mult(p) * m);
        exact_car text; podium jsonb; in_podium boolean;
begin
  if res is null then return; end if;
  podium := coalesce(res->'podium', '[]'::jsonb);
  in_podium := podium ? car;
  exact_car := res->'exact'->>(slot - 1);            -- null when that place is unknown
  if exact_car is not null then
    mx := ex; hit := (exact_car = car);
    pts := case when hit then ex when in_podium then ne else 0 end;
  elsif in_podium then
    pts := ne; mx := ne; hit := false;
  else
    pts := 0; mx := 0; hit := false;
  end if;
  return next;
end $$;

create or replace view public.pick_scores with (security_invoker = false) as
  select k.user_id, k.game_key, g.series, extract(year from g.event_start)::int as yr, k.cls, k.slot, k.car, s.pts, s.mx,
         (s.hit and k.slot = 1) as won_class
  from public.picks k
  join public.games g on g.game_key = k.game_key
  cross join lateral public.pick_score(k.p, k.m, k.slot::int, k.car, g.result->k.cls) s
  where g.result is not null;
revoke all on public.pick_scores from anon, authenticated;

---------------------------------------------------------------- the one way to write picks
create or replace function public.save_picks(p_game text, p_cls text, p_cars text[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare g public.games; uid uuid := auth.uid(); i int; c text; chance double precision; tm double precision;
        kept jsonb; n int := coalesce(array_length(p_cars, 1), 0);
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into g from public.games where game_key = p_game;
  if not found then raise exception 'Unknown game' using errcode = '22023'; end if;
  if now() >= g.race_start or g.result is not null then raise exception 'Picks are locked' using errcode = '22023'; end if;
  if g.entries->p_cls is null then raise exception 'Unknown class' using errcode = '22023'; end if;
  if n > 3 then raise exception 'At most three picks' using errcode = '22023'; end if;
  if (select count(distinct x) from unnest(p_cars) x) <> n then raise exception 'A car can only be picked once' using errcode = '22023'; end if;
  -- what was banked for cars that stay picked (re-sending the same pick, or moving it to another place, must not reset its bonus)
  select coalesce(jsonb_object_agg(k.car, jsonb_build_object('p', k.p, 'm', k.m, 'at', k.picked_at)), '{}'::jsonb) into kept
    from public.picks k where k.user_id = uid and k.game_key = p_game and k.cls = p_cls and k.car = any (p_cars);
  delete from public.picks where user_id = uid and game_key = p_game and cls = p_cls;
  for i in 1 .. n loop
    c := p_cars[i];
    chance := (g.entries->p_cls->>c)::double precision;
    if chance is null then raise exception 'Car % is not in this class', c using errcode = '22023'; end if;
    if kept ? c then
      insert into public.picks(user_id, game_key, cls, slot, car, p, m, picked_at)
        values (uid, p_game, p_cls, i, c, (kept->c->>'p')::double precision, (kept->c->>'m')::double precision, (kept->c->>'at')::timestamptz);
    else
      tm := case when g.quali_start is null or g.quali_end is null then 1 when now() < g.quali_start then 1.25 when now() < g.quali_end then 1 else 0.75 end;
      insert into public.picks(user_id, game_key, cls, slot, car, p, m) values (uid, p_game, p_cls, i, c, chance, tm);
    end if;
  end loop;
  return (select coalesce(jsonb_agg(jsonb_build_object('slot', slot, 'car', car, 'p', p, 'm', m) order by slot), '[]'::jsonb)
          from public.picks where user_id = uid and game_key = p_game and cls = p_cls);
end $$;
revoke all on function public.save_picks(text, text, text[]) from public, anon;
grant execute on function public.save_picks(text, text, text[]) to authenticated;

-- this person's picks for the games that are still open or scored (the app merges them into its local copy)
create or replace function public.my_picks() returns table (game_key text, cls text, slot smallint, car text, p double precision, m double precision)
language sql stable security definer set search_path = public as $$
  select game_key, cls, slot, car, p, m from public.picks where user_id = auth.uid() order by game_key, cls, slot
$$;
revoke all on function public.my_picks() from public, anon;
grant execute on function public.my_picks() to authenticated;

---------------------------------------------------------------- account
-- first sign-in: choose a display name; creates the profile and the invite code
create or replace function public.create_profile(p_name text) returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); code text;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if exists (select 1 from public.profiles where id = uid) then raise exception 'You already have a profile' using errcode = '22023'; end if;
  insert into public.profiles(id, display_name) values (uid, btrim(p_name));
  insert into public.invites(user_id) values (uid) on conflict do nothing;
  select i.code into code from public.invites i where i.user_id = uid;
  return jsonb_build_object('display_name', btrim(p_name), 'invite_code', code);
exception when unique_violation then raise exception 'That name is taken' using errcode = '23505';
end $$;
revoke all on function public.create_profile(text) from public, anon;
grant execute on function public.create_profile(text) to authenticated;

create or replace function public.my_profile() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('display_name', p.display_name, 'show_global', p.show_global, 'invite_code', i.code, 'avatar', p.avatar, 'photo_v', p.photo_v)
  from public.profiles p left join public.invites i on i.user_id = p.id where p.id = auth.uid()
$$;
revoke all on function public.my_profile() from public, anon;
grant execute on function public.my_profile() to authenticated;

---------------------------------------------------------------- friend requests and notifications
-- Entering a friend code sends a REQUEST to the code's owner; friendship exists only once they accept. Notifications (an in-app inbox that a push
-- sender can read later: new rows are the queue) tell the owner about the request and the sender when it is accepted.
create table if not exists public.friend_requests (
  from_user  uuid not null references auth.users(id) on delete cascade,
  to_user    uuid not null references auth.users(id) on delete cascade,
  status     text not null default 'pending' check (status in ('pending', 'declined')),
  created_at timestamptz not null default now(),
  primary key (from_user, to_user),
  check (from_user <> to_user)
);
create index if not exists friend_requests_to on public.friend_requests (to_user);
alter table public.friend_requests enable row level security;
drop policy if exists friend_requests_own on public.friend_requests;
create policy friend_requests_own on public.friend_requests for select to authenticated using (auth.uid() in (from_user, to_user));
revoke insert, update, delete on public.friend_requests from anon, authenticated;

create table if not exists public.notifications (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  type       text not null,                           -- 'friend_request' | 'friend_accepted'
  data       jsonb not null default '{}'::jsonb,      -- {"from": uuid, "name": text}
  created_at timestamptz not null default now(),
  read_at    timestamptz
);
create index if not exists notifications_user on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
drop policy if exists notifications_own on public.notifications;
create policy notifications_own on public.notifications for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.notifications from anon, authenticated;

-- the shared logic: uid asks other. Returns {"status": "sent" | "friends" | "already_friends" | "already_sent", "name": ...}; if they had already asked uid, that is a yes.
create or replace function public._request_friend(uid uuid, other uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare oname text; myname text; req public.friend_requests;
begin
  select display_name into myname from public.profiles where id = uid;
  if myname is null then raise exception 'Choose a display name first' using errcode = '22023'; end if;
  select display_name into oname from public.profiles where id = other;
  if oname is null then raise exception 'No such player' using errcode = '22023'; end if;
  if other = uid then raise exception 'That is you' using errcode = '22023'; end if;
  if exists (select 1 from public.friendships where user_a = least(uid, other) and user_b = greatest(uid, other)) then
    return jsonb_build_object('status', 'already_friends', 'name', oname);
  end if;
  if exists (select 1 from public.friend_requests where from_user = other and to_user = uid and status = 'pending') then
    insert into public.friendships(user_a, user_b) values (least(uid, other), greatest(uid, other)) on conflict do nothing;
    delete from public.friend_requests where (from_user = other and to_user = uid) or (from_user = uid and to_user = other);
    insert into public.notifications(user_id, type, data) values (other, 'friend_accepted', jsonb_build_object('from', uid, 'name', myname));
    return jsonb_build_object('status', 'friends', 'name', oname);
  end if;
  select * into req from public.friend_requests where from_user = uid and to_user = other;
  if found then
    if req.status = 'pending' then return jsonb_build_object('status', 'already_sent', 'name', oname); end if;
    if req.created_at > now() - interval '7 days' then raise exception 'That request was declined. Try again in a week.' using errcode = '22023'; end if;
    update public.friend_requests set status = 'pending', created_at = now() where from_user = uid and to_user = other;
  else
    if (select count(*) from public.friend_requests where from_user = uid and status = 'pending') >= 20 then raise exception 'You have 20 requests waiting. Cancel one first.' using errcode = '22023'; end if;
    insert into public.friend_requests(from_user, to_user) values (uid, other);
  end if;
  insert into public.notifications(user_id, type, data) values (other, 'friend_request', jsonb_build_object('from', uid, 'name', myname));
  return jsonb_build_object('status', 'sent', 'name', oname);
end $$;
revoke all on function public._request_friend(uuid, uuid) from public, anon, authenticated;

-- ask a player you found by name
create or replace function public.request_friend(p_to uuid) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  return public._request_friend(auth.uid(), p_to);
end $$;
revoke all on function public.request_friend(uuid) from public, anon;
grant execute on function public.request_friend(uuid) to authenticated;

-- ask the owner of an invite code (optional: for someone who shares a code instead of a name)
create or replace function public.add_friend(p_code text) returns jsonb language plpgsql security definer set search_path = public as $$
declare other uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select i.user_id into other from public.invites i where i.code = upper(btrim(p_code));
  if other is null then raise exception 'No one has that code' using errcode = '22023'; end if;
  return public._request_friend(auth.uid(), other);
end $$;
revoke all on function public.add_friend(text) from public, anon;
grant execute on function public.add_friend(text) to authenticated;

-- find players by (part of) their display name: at least 3 letters, 10 results, only players who allow it (the same switch as the Everyone leaderboard)
create or replace function public.search_players(p_q text) returns table (id uuid, display_name text, relation text)
language sql stable security definer set search_path = public as $$
  select p.id, p.display_name,
         case when exists (select 1 from public.friendships f where f.user_a = least(auth.uid(), p.id) and f.user_b = greatest(auth.uid(), p.id)) then 'friend'
              when exists (select 1 from public.friend_requests r where r.from_user = auth.uid() and r.to_user = p.id and r.status = 'pending') then 'sent'
              when exists (select 1 from public.friend_requests r where r.from_user = p.id and r.to_user = auth.uid() and r.status = 'pending') then 'incoming'
              else 'none' end
  from public.profiles p
  where auth.uid() is not null and p.id <> auth.uid() and p.show_global and char_length(replace(replace(lower(btrim(p_q)), '%', ''), '_', '')) >= 3
    and lower(p.display_name) like '%' || replace(replace(lower(btrim(p_q)), '%', ''), '_', '') || '%'
  order by (lower(p.display_name) like lower(btrim(p_q)) || '%') desc, lower(p.display_name) limit 10
$$;
revoke all on function public.search_players(text) from public, anon;
grant execute on function public.search_players(text) to authenticated;

-- accept or decline a request someone sent you
create or replace function public.respond_request(p_from uuid, p_accept boolean) returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); myname text; fname text;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not exists (select 1 from public.friend_requests where from_user = p_from and to_user = uid and status = 'pending') then
    raise exception 'That request is no longer there' using errcode = '22023';
  end if;
  select display_name into myname from public.profiles where id = uid;
  select display_name into fname from public.profiles where id = p_from;
  if p_accept then
    insert into public.friendships(user_a, user_b) values (least(uid, p_from), greatest(uid, p_from)) on conflict do nothing;
    delete from public.friend_requests where from_user = p_from and to_user = uid;
    insert into public.notifications(user_id, type, data) values (p_from, 'friend_accepted', jsonb_build_object('from', uid, 'name', myname));
  else
    update public.friend_requests set status = 'declined', created_at = now() where from_user = p_from and to_user = uid;   -- the sender is not told
  end if;
  update public.notifications set read_at = now() where user_id = uid and type = 'friend_request' and data->>'from' = p_from::text and read_at is null;
  return jsonb_build_object('status', case when p_accept then 'accepted' else 'declined' end, 'name', fname);
end $$;
revoke all on function public.respond_request(uuid, boolean) from public, anon;
grant execute on function public.respond_request(uuid, boolean) to authenticated;

create or replace function public.cancel_request(p_to uuid) returns void language sql security definer set search_path = public as $$
  delete from public.friend_requests where from_user = auth.uid() and to_user = p_to
$$;
revoke all on function public.cancel_request(uuid) from public, anon;
grant execute on function public.cancel_request(uuid) to authenticated;

-- requests waiting for me, requests I sent that are still waiting, and my recent notifications
create or replace function public.my_requests() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'incoming', coalesce((select jsonb_agg(jsonb_build_object('id', r.from_user, 'name', p.display_name, 'at', r.created_at) order by r.created_at) from public.friend_requests r join public.profiles p on p.id = r.from_user where r.to_user = auth.uid() and r.status = 'pending'), '[]'::jsonb),
    'outgoing', coalesce((select jsonb_agg(jsonb_build_object('id', r.to_user, 'name', p.display_name, 'at', r.created_at) order by r.created_at) from public.friend_requests r join public.profiles p on p.id = r.to_user where r.from_user = auth.uid() and r.status = 'pending'), '[]'::jsonb),
    'notifications', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'type', n.type, 'name', n.data->>'name', 'track', n.data->>'track', 'at', n.created_at, 'read', n.read_at is not null) order by n.created_at desc) from (select * from public.notifications where user_id = auth.uid() order by created_at desc limit 20) n), '[]'::jsonb),
    'unread', (select count(*) from public.notifications where user_id = auth.uid() and read_at is null))
$$;
revoke all on function public.my_requests() from public, anon;
grant execute on function public.my_requests() to authenticated;

create or replace function public.mark_notifications_read() returns void language sql security definer set search_path = public as $$
  update public.notifications set read_at = now() where user_id = auth.uid() and read_at is null
$$;
revoke all on function public.mark_notifications_read() from public, anon;
grant execute on function public.mark_notifications_read() to authenticated;

create or replace function public.remove_friend(p_friend uuid) returns void language sql security definer set search_path = public as $$
  delete from public.friendships where least(auth.uid(), p_friend) = user_a and greatest(auth.uid(), p_friend) = user_b
$$;
revoke all on function public.remove_friend(uuid) from public, anon;
grant execute on function public.remove_friend(uuid) to authenticated;

create or replace function public.my_friends() returns table (id uuid, display_name text)
language sql stable security definer set search_path = public as $$
  select p.id, p.display_name from public.friendships f
  join public.profiles p on p.id = case when f.user_a = auth.uid() then f.user_b else f.user_a end
  where auth.uid() in (f.user_a, f.user_b) order by lower(p.display_name)
$$;
revoke all on function public.my_friends() from public, anon;
grant execute on function public.my_friends() to authenticated;

create or replace function public.report_user(p_user uuid, p_reason text) returns void language sql security definer set search_path = public as $$
  insert into public.reports(reporter, reported, reason) values (auth.uid(), p_user, left(coalesce(p_reason, ''), 300))
$$;
revoke all on function public.report_user(uuid, text) from public, anon;
grant execute on function public.report_user(uuid, text) to authenticated;

-- deletes the person, their profile, picks, friendships and invite (all cascade from auth.users)
create or replace function public.delete_my_account() returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

---------------------------------------------------------------- leaderboards
-- p_scope: 'global' (everyone who shows on it) or 'friends' (you and your friends); p_year: calendar year; p_series: a series id or null for all;
-- p_game: one weekend's game_key or null for the whole season. Returns at most 100 rows, plus you if you are further down.
create or replace function public.leaderboard(p_scope text, p_year int, p_series text default null, p_game text default null)
returns table (rank bigint, user_id uuid, display_name text, points bigint, possible bigint, weekends bigint, winners bigint, is_me boolean)
language sql stable security definer set search_path = public as $$
  with ids as (
    select auth.uid() as uid
  ), pool as (
    select p.id, p.display_name from public.profiles p, ids
    where (p_scope = 'global' and (p.show_global or p.id = ids.uid))
       or (p_scope = 'friends' and (p.id = ids.uid or exists (select 1 from public.friendships f where (f.user_a = ids.uid and f.user_b = p.id) or (f.user_b = ids.uid and f.user_a = p.id))))
  ), tot as (
    select pool.id, pool.display_name,
           coalesce(sum(s.pts), 0) as points, coalesce(sum(s.mx), 0) as possible,
           count(distinct s.game_key) as weekends,
           coalesce(sum(case when s.won_class then 1 else 0 end), 0) as winners
    from pool left join public.pick_scores s on s.user_id = pool.id and s.yr = p_year
         and (p_series is null or s.series = p_series) and (p_game is null or s.game_key = p_game)
    group by pool.id, pool.display_name
    having (p_scope = 'friends') or count(s.game_key) > 0
  ), ranked as (
    select dense_rank() over (order by points desc) as rank, id, display_name, points, possible, weekends, winners from tot
  )
  select r.rank, r.id, r.display_name, r.points, r.possible, r.weekends, r.winners, (r.id = (select uid from ids)) as is_me
  from ranked r where r.rank <= 100 or r.id = (select uid from ids) order by r.rank, lower(r.display_name)
$$;
revoke all on function public.leaderboard(text, int, text, text) from public, anon;
grant execute on function public.leaderboard(text, int, text, text) to authenticated;

-- a friend's picks for a game that has started (RLS also enforces it)
create or replace function public.friend_picks(p_game text) returns table (user_id uuid, display_name text, cls text, slot smallint, car text)
language sql stable security definer set search_path = public as $$
  select k.user_id, p.display_name, k.cls, k.slot, k.car from public.picks k
  join public.profiles p on p.id = k.user_id join public.games g on g.game_key = k.game_key
  where k.game_key = p_game and now() >= g.race_start
    and exists (select 1 from public.friendships f where (f.user_a = auth.uid() and f.user_b = k.user_id) or (f.user_b = auth.uid() and f.user_a = k.user_id))
  order by lower(p.display_name), k.cls, k.slot
$$;
revoke all on function public.friend_picks(text) from public, anon;
grant execute on function public.friend_picks(text) to authenticated;

---------------------------------------------------------------- passports (stamps and badge dates, synced from the phone)
-- The phone keeps the passport and stays the master copy; signed in, it sends it here so a friend, or anyone on the Everyone leaderboard,
-- can open it from the leaderboard or the friends list. The phone verifies the check-in (location + race weekend): this is not tamper-proof,
-- so the passport is shown but never ranked. Written only through sync_passport(); read only through passport_of().
create table if not exists public.passports (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  stamps     jsonb not null default '[]',
  unlocked   jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.passports enable row level security;
revoke all on public.passports from anon, authenticated;

-- merges what the phone sends with what is stored (union: nothing is ever removed, the earliest time wins) and returns the merged passport
create or replace function public.sync_passport(p_stamps jsonb, p_unlocked jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); old public.passports; st jsonb; ul jsonb; myname text; ck record;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not exists (select 1 from public.profiles where id = uid) then raise exception 'Choose a name first' using errcode = '22023'; end if;
  if jsonb_typeof(p_stamps) is distinct from 'array' or jsonb_typeof(p_unlocked) is distinct from 'object'
     or jsonb_array_length(p_stamps) > 1000 or (select count(*) from jsonb_object_keys(p_unlocked)) > 400 then
    raise exception 'That passport does not look right' using errcode = '22023';
  end if;
  select * into old from public.passports where user_id = uid;
  select coalesce(jsonb_agg(jsonb_build_object('t', t, 'ev', ev, 'day', day, 'at', at) order by at, t), '[]') into st from (
    select distinct on (t, day) t, ev, day, at from (
      select e->>'t' as t, e->>'ev' as ev, e->>'day' as day,
             case when e->>'at' ~ '^[0-9]{1,15}$' then (e->>'at')::bigint else 0 end as at
      from jsonb_array_elements(coalesce(old.stamps, '[]') || p_stamps) e where jsonb_typeof(e) = 'object'
    ) s
    where t ~ '^[a-z0-9-]{1,40}$' and ev ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' and day ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    order by t, day, at limit 1000
  ) d;
  select coalesce(jsonb_object_agg(k, v), '{}') into ul from (
    select k, min(v) as v from (
      select kv.key as k, case when kv.value::text ~ '^[0-9]{1,15}$' then kv.value::text::bigint else 0 end as v
      from jsonb_each(coalesce(old.unlocked, '{}')) kv where jsonb_typeof(kv.value) = 'number'
      union all
      select kv.key, case when kv.value::text ~ '^[0-9]{1,15}$' then kv.value::text::bigint else 0 end
      from jsonb_each(p_unlocked) kv where jsonb_typeof(kv.value) = 'number'
    ) u where k ~ '^[A-Za-z0-9:_.-]{1,60}$' group by k order by k limit 400
  ) m;
  -- a check-in that is new to the server AND was made in the last 6 hours (a restore or an old stamp never notifies) tells each friend who has
  -- friend check-ins on (profiles.checkin_push, default on): a 'friend_checkin' notification, which the notifications trigger sends as a push
  select display_name into myname from public.profiles where id = uid;
  for ck in
    select e->>'t' as t, e->>'day' as day from jsonb_array_elements(st) e
    where (e->>'at')::bigint > (extract(epoch from now()) * 1000)::bigint - 21600000
      and not exists (select 1 from jsonb_array_elements(coalesce(old.stamps, '[]'::jsonb)) o where o->>'t' = e->>'t' and o->>'day' = e->>'day')
    limit 3
  loop
    insert into public.notifications(user_id, type, data)
    select fr.id, 'friend_checkin', jsonb_build_object('from', uid, 'name', myname, 'track', ck.t, 'day', ck.day)
    from (select case when f.user_a = uid then f.user_b else f.user_a end as id from public.friendships f where uid in (f.user_a, f.user_b)) fr
    join public.profiles pr on pr.id = fr.id and pr.checkin_push;
  end loop;
  insert into public.passports(user_id, stamps, unlocked, updated_at) values (uid, st, ul, now())
  on conflict (user_id) do update set stamps = excluded.stamps, unlocked = excluded.unlocked, updated_at = now();
  return jsonb_build_object('stamps', st, 'unlocked', ul);
end $$;
revoke all on function public.sync_passport(jsonb, jsonb) from public, anon;
grant execute on function public.sync_passport(jsonb, jsonb) to authenticated;

-- someone's passport: yours, a friend's, or a player who shows on the Everyone leaderboard (the same rule as the leaderboards)
create or replace function public.passport_of(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); r jsonb;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'Player not found' using errcode = '22023'; end if;
  if p_user <> uid
     and not exists (select 1 from public.friendships f where (f.user_a = uid and f.user_b = p_user) or (f.user_b = uid and f.user_a = p_user))
     and not exists (select 1 from public.profiles where id = p_user and show_global) then
    raise exception 'This passport is private' using errcode = '42501';
  end if;
  select jsonb_build_object('id', p.id, 'name', p.display_name, 'stamps', coalesce(s.stamps, '[]'::jsonb), 'unlocked', coalesce(s.unlocked, '{}'::jsonb))
    into r from public.profiles p left join public.passports s on s.user_id = p.id where p.id = p_user;
  return r;
end $$;
revoke all on function public.passport_of(uuid) from public, anon;
grant execute on function public.passport_of(uuid) to authenticated;

-- friends checked in at a track today (a friend's stamp for that track and that track-local day): the hub's "Friends here" card. Friends only, even for public accounts.
create or replace function public.friends_at(p_track text, p_day text) returns table (user_id uuid, display_name text, since bigint)
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if p_track !~ '^[a-z0-9-]{1,40}$' or p_day !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Bad track or day' using errcode = '22023'; end if;
  return query
    select pr.id, pr.display_name, min((e->>'at')::bigint)
    from public.friendships f
    join public.profiles pr on pr.id = case when f.user_a = uid then f.user_b else f.user_a end
    join public.passports pp on pp.user_id = pr.id
    cross join lateral jsonb_array_elements(pp.stamps) e
    where uid in (f.user_a, f.user_b) and e->>'t' = p_track and e->>'day' = p_day
    group by pr.id, pr.display_name order by min((e->>'at')::bigint), lower(pr.display_name) limit 50;
end $$;
revoke all on function public.friends_at(text, text) from public, anon;
grant execute on function public.friends_at(text, text) to authenticated;

-- the recap's "with friends": race weekends (same track, same weekend) that you and each friend both checked in at, in a calendar year
create or replace function public.friends_shared(p_year int) returns table (user_id uuid, display_name text, t text, ev text)
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  return query
    with me as (
      select distinct e->>'t' as t, e->>'ev' as ev from public.passports p, jsonb_array_elements(p.stamps) e
      where p.user_id = uid and e->>'ev' like p_year::text || '-%'
    ), fr as (
      select case when f.user_a = uid then f.user_b else f.user_a end as id from public.friendships f where uid in (f.user_a, f.user_b)
    )
    select distinct pr.id, pr.display_name, m.t, m.ev
    from fr join public.profiles pr on pr.id = fr.id join public.passports pp on pp.user_id = fr.id
    cross join lateral jsonb_array_elements(pp.stamps) fe
    join me m on m.t = fe.value->>'t' and m.ev = fe.value->>'ev'
    order by pr.display_name, m.ev, m.t;
end $$;
revoke all on function public.friends_shared(int) from public, anon;
grant execute on function public.friends_shared(int) to authenticated;

-- a friend's picks and how they scored, for one year: only weekends whose race has started (picks stay secret until then), only for yourself and friends
create or replace function public.friend_season(p_user uuid, p_year int)
returns table (game_key text, cls text, slot smallint, car text, pts integer, mx integer, hit boolean)
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if p_user <> uid and not exists (select 1 from public.friendships f where (f.user_a = uid and f.user_b = p_user) or (f.user_b = uid and f.user_a = p_user)) then
    raise exception 'Picks are shared with friends only' using errcode = '42501';
  end if;
  return query
    select k.game_key, k.cls, k.slot, k.car, s.pts, s.mx, s.hit
    from public.picks k join public.games g on g.game_key = k.game_key
    left join lateral public.pick_score(k.p, k.m, k.slot::int, k.car, g.result->k.cls) s on true
    where k.user_id = p_user and extract(year from g.event_start)::int = p_year and now() >= g.race_start
    order by g.event_start desc, k.game_key, k.cls, k.slot;
end $$;
revoke all on function public.friend_season(uuid, int) from public, anon;
grant execute on function public.friend_season(uuid, int) to authenticated;

-- ADMIN ONLY (run in the SQL editor, which is not a signed-in player): add a passport stamp for a player whose check-in failed at the track.
--   select public.admin_add_stamp('Their display name', 'cota', '2026-10-23', '2026-10-24');   -- name, track id, event start day, the day they were there
-- The player's phone picks it up the next time they open the app signed in. Nobody signed in can call this.
create or replace function public.admin_add_stamp(p_name text, p_track text, p_event text, p_day text) returns text
language plpgsql security definer set search_path = public as $$
declare uid uuid; cur jsonb;
begin
  if p_track !~ '^[a-z0-9-]{1,40}$' or p_event !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or p_day !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Bad track or date'; end if;
  select id into uid from public.profiles where lower(display_name) = lower(p_name);
  if uid is null then raise exception 'No player named %', p_name; end if;
  select stamps into cur from public.passports where user_id = uid;
  cur := coalesce(cur, '[]'::jsonb);
  if exists (select 1 from jsonb_array_elements(cur) e where e->>'t' = p_track and e->>'day' = p_day) then return 'already stamped'; end if;
  insert into public.passports(user_id, stamps, unlocked) values (uid, jsonb_build_array(jsonb_build_object('t', p_track, 'ev', p_event, 'day', p_day, 'at', (extract(epoch from (p_day::date + time '12:00')) * 1000)::bigint)), '{}')
  on conflict (user_id) do update set stamps = public.passports.stamps || excluded.stamps, updated_at = now();
  return 'stamped ' || p_name || ' at ' || p_track || ' on ' || p_day;
end $$;
revoke all on function public.admin_add_stamp(text, text, text, text) from public, anon, authenticated;

-- the look of a list of players: the chosen colour scheme for anyone, the photo version only for yourself and your friends (the photo itself is also friends-only in storage)
create or replace function public.avatars_of(p_ids uuid[]) returns table (id uuid, avatar text, photo_v bigint)
language sql stable security definer set search_path = public as $$
  select p.id, p.avatar,
         case when p.id = auth.uid() or exists (select 1 from public.friendships f where (f.user_a = auth.uid() and f.user_b = p.id) or (f.user_b = auth.uid() and f.user_a = p.id)) then p.photo_v end
  from public.profiles p where auth.uid() is not null and p.id = any (p_ids[1:200])
$$;
revoke all on function public.avatars_of(uuid[]) from public, anon;
grant execute on function public.avatars_of(uuid[]) to authenticated;

---------------------------------------------------------------- push notifications (iPhone: APNs, Android: Firebase Cloud Messaging)
-- Phones register a device token; every new row in `notifications` calls the `push` edge function (supabase/functions/push/index.ts), which sends it.
create table if not exists public.push_tokens (
  token      text primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  platform   text not null check (platform in ('ios', 'android')),
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;     -- no policies: only the functions below and the service role touch it
revoke all on public.push_tokens from anon, authenticated;

create or replace function public.register_push_token(p_token text, p_platform text) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if p_platform not in ('ios', 'android') or char_length(coalesce(p_token, '')) < 20 or char_length(p_token) > 400 then raise exception 'Bad token' using errcode = '22023'; end if;
  insert into public.push_tokens(token, user_id, platform) values (p_token, auth.uid(), p_platform)
    on conflict (token) do update set user_id = auth.uid(), platform = p_platform, updated_at = now();   -- a phone that changes account moves its token
end $$;
revoke all on function public.register_push_token(text, text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;

create or replace function public.unregister_push_token(p_token text) returns void language sql security definer set search_path = public as $$
  delete from public.push_tokens where token = p_token and user_id = auth.uid()
$$;
revoke all on function public.unregister_push_token(text) from public, anon;
grant execute on function public.unregister_push_token(text) to authenticated;

-- the shared secret between this trigger and the edge function lives in a table the app can never read
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.config (key text primary key, value text not null);
revoke all on private.config from public, anon, authenticated;

create or replace function private.notify_push() returns trigger language plpgsql security definer set search_path = public, private as $$
declare sec text;
begin
  select value into sec from private.config where key = 'push_secret';
  if sec is null then return new; end if;                       -- not set up yet: the in-app notices still work
  perform net.http_post(url := 'https://hspehgxhksctfegcfgyv.supabase.co/functions/v1/push',
                        headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', sec),
                        body := jsonb_build_object('id', new.id));
  return new;
exception when others then return new;                          -- a push problem must never block the notification itself
end $$;
drop trigger if exists notifications_push on public.notifications;
create trigger notifications_push after insert on public.notifications for each row execute function private.notify_push();
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then create extension if not exists pg_net; end if;
exception when others then null;
end $$;


-- Friend check-ins: when a friend's passport gets a NEW check-in (sync_passport above), you get a push "<name> checked in at <track>" unless you switch it off
-- (Settings > Friend check-ins, profiles.checkin_push). Friends only; the same people can already see it in the hub's Friends here card.
alter table public.profiles add column if not exists checkin_push boolean not null default true;
create or replace function public.set_checkin_push(p_on boolean) returns void language sql security definer set search_path = public as $$
  update public.profiles set checkin_push = coalesce(p_on, true) where id = auth.uid()
$$;
revoke all on function public.set_checkin_push(boolean) from public, anon;
grant execute on function public.set_checkin_push(boolean) to authenticated;

---------------------------------------------------------------- Thursday "lock in your picks" push
-- Every Thursday at 16:00 UTC (noon in New York) pg_cron calls the `push` edge function with {"picks": true}. The function asks pick_reminder_targets() who to
-- nudge: players with a registered phone who have not finished their 3 picks in some class of a game whose event starts on that Thursday or the days after
-- (the Thursday on or before the event's first day is today) and whose race has not started. A player can switch it off (profiles.pick_remind).
alter table public.profiles add column if not exists pick_remind boolean not null default true;
create or replace function public.set_pick_reminders(p_on boolean) returns void language sql security definer set search_path = public as $$
  update public.profiles set pick_remind = coalesce(p_on, true) where id = auth.uid()
$$;
revoke all on function public.set_pick_reminders(boolean) from public, anon;
grant execute on function public.set_pick_reminders(boolean) to authenticated;
-- The series a player follows (the phone sends it, see pickSeriesSync in js/app.js): the Thursday reminder only covers games of those series.
-- NULL = the phone has not said yet (an older app version): every game, as before.
alter table public.profiles add column if not exists pick_series text[];
create or replace function public.set_pick_series(p_series text[]) returns boolean language sql security definer set search_path = public as $$
  with u as (update public.profiles set pick_series = (select coalesce(array_agg(distinct left(x, 40)), '{}') from unnest(p_series[1:60]) x) where id = auth.uid() returning 1)
  select exists (select 1 from u)
$$;
revoke all on function public.set_pick_series(text[]) from public, anon;
grant execute on function public.set_pick_series(text[]) to authenticated;
create or replace function public.pick_reminder_targets(p_day date default current_date) returns table (token text, platform text, game_key text, title text, quali_start timestamptz)
language sql stable security definer set search_path = public as $$
  select t.token, t.platform, g.game_key, g.title, g.quali_start
  from public.games g
  join public.push_tokens t on true
  join public.profiles pr on pr.id = t.user_id and pr.pick_remind
  where g.race_start > now()
    and not exists (select 1 from private.config where key = 'event_open' and value = '1')   -- the garage is open to everyone: this reminder stops with it
    and (pr.pick_series is null or g.series = any(pr.pick_series))
    and g.event_start >= p_day
    and g.event_start - ((extract(dow from g.event_start)::int + 3) % 7) = p_day
    and exists (select 1 from jsonb_object_keys(g.entries) c
                where (select count(*) from public.picks k where k.user_id = t.user_id and k.game_key = g.game_key and k.cls = c) < 3)
$$;
revoke all on function public.pick_reminder_targets(date) from public, anon, authenticated;
grant execute on function public.pick_reminder_targets(date) to service_role;
do $$ begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'pick-reminders';
  perform cron.schedule('pick-reminders', '0 16 * * 4', $cron$
    select net.http_post(url := 'https://hspehgxhksctfegcfgyv.supabase.co/functions/v1/push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', (select value from private.config where key = 'push_secret')),
      body := '{"picks": true}'::jsonb)
  $cron$);
exception when others then raise notice 'pg_cron not set up (%): enable the pg_cron extension in Database > Extensions, then run this file again', sqlerrm;
end $$;

---------------------------------------------------------------- rain alerts (push when rain is about to start where you are)
-- Every 5 minutes pg_cron calls the `push` edge function with {"rain": true}. rain_candidates() lists phones of players who checked in at a track in the last 14
-- hours (a stamp in their synced passport), have push on, have not switched rain alerts off (profiles.rain_alerts) and were not alerted for that track in the
-- last 3 hours. The function reads each track's forecast from our own /api/weather and sends "Rain at <track>" only when rain starts within about 20 minutes.
alter table public.profiles add column if not exists rain_alerts boolean not null default true;
create or replace function public.set_rain_alerts(p_on boolean) returns void language sql security definer set search_path = public as $$
  update public.profiles set rain_alerts = coalesce(p_on, true) where id = auth.uid()
$$;
revoke all on function public.set_rain_alerts(boolean) from public, anon;
grant execute on function public.set_rain_alerts(boolean) to authenticated;
create table if not exists public.rain_alerts_sent (user_id uuid not null references auth.users(id) on delete cascade, track text not null, sent_at timestamptz not null default now());
create index if not exists rain_alerts_sent_idx on public.rain_alerts_sent (user_id, track, sent_at desc);
alter table public.rain_alerts_sent enable row level security;     -- no policies: only the functions below touch it
revoke all on public.rain_alerts_sent from anon, authenticated;
create or replace function public.rain_candidates() returns table (user_id uuid, token text, platform text, track text)
language sql stable security definer set search_path = public as $$
  select distinct t.user_id, t.token, t.platform, e->>'t'
  from public.passports pp
  cross join lateral jsonb_array_elements(pp.stamps) e
  join public.profiles pr on pr.id = pp.user_id and pr.rain_alerts
  join public.push_tokens t on t.user_id = pp.user_id
  where (e->>'at')::bigint > (extract(epoch from now()) * 1000 - 14 * 3600 * 1000)::bigint
    and e->>'t' ~ '^[a-z0-9-]{1,40}$'
    and not exists (select 1 from public.rain_alerts_sent s where s.user_id = pp.user_id and s.track = e->>'t' and s.sent_at > now() - interval '3 hours')
$$;
revoke all on function public.rain_candidates() from public, anon, authenticated;
grant execute on function public.rain_candidates() to service_role;
create or replace function public.rain_mark(p_users uuid[], p_track text) returns void language sql security definer set search_path = public as $$
  insert into public.rain_alerts_sent(user_id, track) select unnest(p_users), p_track
$$;
revoke all on function public.rain_mark(uuid[], text) from public, anon, authenticated;
grant execute on function public.rain_mark(uuid[], text) to service_role;
do $$ begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'rain-alerts';
  perform cron.schedule('rain-alerts', '*/5 * * * *', $cron$
    select net.http_post(url := 'https://hspehgxhksctfegcfgyv.supabase.co/functions/v1/push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', (select value from private.config where key = 'push_secret')),
      body := '{"rain": true}'::jsonb)
  $cron$);
exception when others then raise notice 'pg_cron not set up (%): enable the pg_cron extension in Database > Extensions, then run this file again', sqlerrm;
end $$;

---------------------------------------------------------------- profile photos (private storage: you and your friends can read a photo, only you can write yours)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 262144, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 262144, allowed_mime_types = array['image/jpeg'];
drop policy if exists avatars_read on storage.objects;
create policy avatars_read on storage.objects for select to authenticated using (
  bucket_id = 'avatars' and name ~ '^[0-9a-f-]{36}\.jpg$' and (
    name = auth.uid()::text || '.jpg'
    or exists (select 1 from public.friendships f where (f.user_a = auth.uid() and f.user_b::text || '.jpg' = name) or (f.user_b = auth.uid() and f.user_a::text || '.jpg' = name))
  )
);
drop policy if exists avatars_write on storage.objects;
create policy avatars_write on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and name = auth.uid()::text || '.jpg');
drop policy if exists avatars_update on storage.objects;
create policy avatars_update on storage.objects for update to authenticated using (bucket_id = 'avatars' and name = auth.uid()::text || '.jpg') with check (bucket_id = 'avatars' and name = auth.uid()::text || '.jpg');
drop policy if exists avatars_delete on storage.objects;
create policy avatars_delete on storage.objects for delete to authenticated using (bucket_id = 'avatars' and name = auth.uid()::text || '.jpg');

---------------------------------------------------------------- anonymous usage counts (js/usage.js)
-- One row per event: a random device number (not an account), the event name and a short argument (a screen, track or series id).
-- Nobody can read or write the table through the API (row-level security, no policies); the app writes only through track_events(),
-- which checks the event names, limits each device to 400 rows a day and keeps no IP address. Read the totals in the SQL editor (docs/usage-counts.md).
create table if not exists public.usage_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  day date not null default ((now() at time zone 'utc')::date),
  did text not null,
  plat text,
  ev text not null,
  arg text
);
create index if not exists usage_events_day_ev on public.usage_events (day, ev);
create index if not exists usage_events_did on public.usage_events (did, day);
alter table public.usage_events enable row level security;
create or replace function public.track_events(p_did text, p_plat text, p_ev jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare e jsonb;
begin
  if p_did is null or length(p_did) < 8 or length(p_did) > 64 then return; end if;
  if p_ev is null or jsonb_typeof(p_ev) <> 'array' then return; end if;
  if (select count(*) from public.usage_events where did = p_did and day = ((now() at time zone 'utc')::date)) > 400 then return; end if;
  for e in select value from jsonb_array_elements(p_ev) limit 30 loop
    if (e->>'ev') in ('open', 'screen', 'track', 'pick', 'going', 'directions', 'checkin') then
      insert into public.usage_events (did, plat, ev, arg) values (p_did, left(coalesce(p_plat, ''), 12), e->>'ev', left(e->>'arg', 60));
    end if;
  end loop;
end $$;
revoke all on function public.track_events(text, text, jsonb) from public;
grant execute on function public.track_events(text, text, jsonb) to anon, authenticated;

---------------------------------------------------------------- feedback notes (Settings > Send feedback, js/usage.js)
-- Read them in the SQL editor: select at, kind, msg, contact, ctx from feedback order by at desc;
create table if not exists public.feedback (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  did text not null,
  kind text not null,
  msg text not null,
  contact text,
  ctx jsonb
);
alter table public.feedback enable row level security;   -- no policies: nobody can read or write it through the API
create or replace function public.send_feedback(p_did text, p_kind text, p_msg text, p_contact text, p_ctx jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_did is null or length(p_did) < 8 or length(p_did) > 64 then raise exception 'bad device'; end if;
  if p_kind not in ('idea', 'problem', 'other') then raise exception 'bad kind'; end if;
  if p_msg is null or length(trim(p_msg)) < 3 or length(p_msg) > 1000 then raise exception 'bad message'; end if;
  if (select count(*) from public.feedback where did = p_did and at > now() - interval '1 day') >= 5 then raise exception 'too many notes today'; end if;
  if (select count(*) from public.feedback where at > now() - interval '1 day') >= 100 then raise exception 'busy'; end if;   -- all phones together: the device id is made up by the sender
  insert into public.feedback (did, kind, msg, contact, ctx)
  values (p_did, p_kind, trim(p_msg), left(p_contact, 80), case when p_ctx is not null and length(p_ctx::text) < 2000 then p_ctx else null end);
end $$;
revoke all on function public.send_feedback(text, text, text, text, jsonb) from public;
grant execute on function public.send_feedback(text, text, text, text, jsonb) to anon, authenticated;

---------------------------------------------------------------- daily feedback email (tools/feedback_digest.mjs, .github/workflows/feedback-digest.yml)
-- digested_at marks notes already emailed. daily_stats() gives the usage totals for the email; only the service role (the GitHub job) can call it.
alter table public.feedback add column if not exists digested_at timestamptz;
create or replace function public.daily_stats(p_from date, p_to date)
returns jsonb language sql security definer set search_path = public as $$
  select jsonb_build_object(
    'people', (select count(distinct did) from usage_events where day between p_from and p_to),
    'opens', (select count(*) from usage_events where ev = 'open' and day between p_from and p_to),
    'new_people', (select count(*) from (select did, min(day) as first_day from usage_events group by did) f where first_day between p_from and p_to),
    'picks', (select count(*) from usage_events where ev = 'pick' and day between p_from and p_to),
    'checkins', (select count(*) from usage_events where ev = 'checkin' and day between p_from and p_to),
    'top_tracks', coalesce((select jsonb_agg(jsonb_build_array(arg, n)) from (select arg, count(distinct did) as n from usage_events where ev = 'track' and day between p_from and p_to group by arg order by n desc, arg limit 5) t), '[]'::jsonb),
    'top_screens', coalesce((select jsonb_agg(jsonb_build_array(arg, n)) from (select arg, count(distinct did) as n from usage_events where ev = 'screen' and day between p_from and p_to group by arg order by n desc, arg limit 5) s), '[]'::jsonb)
  )
$$;
revoke all on function public.daily_stats(date, date) from public, anon, authenticated;
grant execute on function public.daily_stats(date, date) to service_role;

---------------------------------------------------------------- race tags (Race Log: "who went with you", Nov 27 2026)
-- A friend can tag a friend in a race weekend. The tagged friend sees it IN THE APP (their Passport > My races; there is no push notification and nothing is written
-- to `notifications`) and chooses "Add to my log" or "No thanks". Only accepted friends can tag you, and you can switch tags off. Sender and receiver see each other
-- under "With" once it is accepted; a decline is never shown to the sender (it just stays "sent").
alter table public.profiles add column if not exists allow_tags boolean not null default true;

create or replace function public.my_profile() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('display_name', p.display_name, 'show_global', p.show_global, 'invite_code', i.code, 'avatar', p.avatar, 'photo_v', p.photo_v, 'allow_tags', p.allow_tags)
  from public.profiles p left join public.invites i on i.user_id = p.id where p.id = auth.uid()
$$;
revoke all on function public.my_profile() from public, anon;
grant execute on function public.my_profile() to authenticated;

create table if not exists public.race_tags (
  id           bigint generated always as identity primary key,
  from_user    uuid not null references auth.users(id) on delete cascade,
  to_user      uuid not null references auth.users(id) on delete cascade,
  track        text not null check (track ~ '^[a-z0-9-]{1,40}$'),
  ev           text not null check (ev ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),     -- the event's first day, as in the app's track files
  title        text not null default '' check (char_length(title) <= 80),
  status       text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at   timestamptz not null default now(),
  responded_at timestamptz,
  unique (from_user, to_user, track, ev),
  check (from_user <> to_user)
);
create index if not exists race_tags_to on public.race_tags (to_user, status);
create index if not exists race_tags_from on public.race_tags (from_user, created_at desc);
alter table public.race_tags enable row level security;
drop policy if exists race_tags_own on public.race_tags;
create policy race_tags_own on public.race_tags for select to authenticated using (auth.uid() in (from_user, to_user));
revoke insert, update, delete on public.race_tags from anon, authenticated;

create or replace function public._are_friends(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.friendships where user_a = least(a, b) and user_b = greatest(a, b))
$$;
revoke all on function public._are_friends(uuid, uuid) from public, anon, authenticated;

-- tag a friend. Returns 'pending' | 'accepted' | 'off' (they have tags switched off). At most 40 new tags a day.
create or replace function public.tag_friend(p_to uuid, p_track text, p_ev text, p_title text) returns text language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); st text;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if p_to is null or p_to = uid or not public._are_friends(uid, p_to) then raise exception 'You can only tag friends' using errcode = '42501'; end if;
  if p_track !~ '^[a-z0-9-]{1,40}$' or p_ev !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Bad race' using errcode = '22023'; end if;
  if not (select allow_tags from public.profiles where id = p_to) then return 'off'; end if;
  select status into st from public.race_tags where from_user = uid and to_user = p_to and track = p_track and ev = p_ev;
  if st is not null then return case when st = 'accepted' then 'accepted' else 'pending' end; end if;
  if (select count(*) from public.race_tags where from_user = uid and created_at > now() - interval '1 day') >= 40 then raise exception 'Too many tags today' using errcode = '54000'; end if;
  insert into public.race_tags(from_user, to_user, track, ev, title) values (uid, p_to, p_track, p_ev, left(coalesce(p_title, ''), 80));
  return 'pending';
end $$;
revoke all on function public.tag_friend(uuid, text, text, text) from public, anon;
grant execute on function public.tag_friend(uuid, text, text, text) to authenticated;

-- take a tag back (sender)
create or replace function public.untag_friend(p_to uuid, p_track text, p_ev text) returns void language sql security definer set search_path = public as $$
  delete from public.race_tags where from_user = auth.uid() and to_user = p_to and track = p_track and ev = p_ev
$$;
revoke all on function public.untag_friend(uuid, text, text) from public, anon;
grant execute on function public.untag_friend(uuid, text, text) to authenticated;

-- tags waiting for me (pending), newest first
create or replace function public.my_tags() returns table (id bigint, from_user uuid, from_name text, track text, ev text, title text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select t.id, t.from_user, p.display_name, t.track, t.ev, t.title, t.created_at
  from public.race_tags t join public.profiles p on p.id = t.from_user
  where t.to_user = auth.uid() and t.status = 'pending' and public._are_friends(t.from_user, t.to_user)
  order by t.created_at desc limit 20
$$;
revoke all on function public.my_tags() from public, anon;
grant execute on function public.my_tags() to authenticated;

-- answer a tag (receiver)
create or replace function public.respond_tag(p_id bigint, p_accept boolean) returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); r record;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  update public.race_tags set status = case when p_accept then 'accepted' else 'declined' end, responded_at = now()
    where id = p_id and to_user = uid and status = 'pending' returning * into r;
  if r.id is null then return null; end if;
  return jsonb_build_object('track', r.track, 'ev', r.ev, 'title', r.title, 'status', r.status, 'from', r.from_user,
    'from_name', (select display_name from public.profiles where id = r.from_user));
end $$;
revoke all on function public.respond_tag(bigint, boolean) from public, anon;
grant execute on function public.respond_tag(bigint, boolean) to authenticated;

-- who is linked to me for one race: friends I tagged ('sent' until they accept, then 'joined'; a decline still reads 'sent') and friends who tagged me and I accepted ('joined')
create or replace function public.race_with(p_track text, p_ev text) returns table (user_id uuid, display_name text, state text)
language sql stable security definer set search_path = public as $$
  select p.id, p.display_name, case when t.status = 'accepted' then 'joined' else 'sent' end
  from public.race_tags t join public.profiles p on p.id = t.to_user
  where t.from_user = auth.uid() and t.track = p_track and t.ev = p_ev and public._are_friends(t.from_user, t.to_user)
  union all
  select p.id, p.display_name, 'joined'
  from public.race_tags t join public.profiles p on p.id = t.from_user
  where t.to_user = auth.uid() and t.track = p_track and t.ev = p_ev and t.status = 'accepted' and public._are_friends(t.from_user, t.to_user)
$$;
revoke all on function public.race_with(text, text) from public, anon;
grant execute on function public.race_with(text, text) to authenticated;

-- let friends tag me (default on)
create or replace function public.set_allow_tags(p_on boolean) returns void language sql security definer set search_path = public as $$
  update public.profiles set allow_tags = coalesce(p_on, true) where id = auth.uid()
$$;
revoke all on function public.set_allow_tags(boolean) from public, anon;
grant execute on function public.set_allow_tags(boolean) to authenticated;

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

---------------------------------------------------------------- social: who's going and reactions (Dec 8 2026)
-- Paste the whole block into the Supabase SQL Editor (safe to run again; run leagues.sql first, reactions use league membership).
-- The same block ends supabase/schema.sql: keep them in step. Everything goes through the functions; no table is readable by the app.

alter table public.profiles add column if not exists share_going boolean not null default true;

create table if not exists public.going (
  user_id uuid not null references auth.users(id) on delete cascade,
  t       text not null check (t ~ '^[a-z0-9-]{2,60}$'),
  ev      date not null,
  primary key (user_id, t, ev)
);
create index if not exists going_ev on public.going (ev);
create table if not exists public.reactions (
  from_user  uuid not null references auth.users(id) on delete cascade,
  to_user    uuid not null references auth.users(id) on delete cascade,
  kind       text not null check (kind in ('picks', 'stamp')),
  ref        text not null check (length(ref) between 3 and 120),   -- picks: the game key; stamp: "<track>|<weekend start>"
  emoji      text not null check (emoji in ('👏', '🔥', '😂', '😮', '👀')),
  created_at timestamptz not null default now(),
  primary key (from_user, to_user, kind, ref)
);
create index if not exists reactions_to on public.reactions (to_user, created_at desc);
alter table public.going enable row level security;       -- no policies on purpose
alter table public.reactions enable row level security;
revoke all on public.going, public.reactions from anon, authenticated;

create or replace function public._friends_with(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.friendships f where (f.user_a = a and f.user_b = b) or (f.user_a = b and f.user_b = a))
$$;
create or replace function public._can_react(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select public._friends_with(a, b) or exists (select 1 from public.league_members x join public.league_members y on y.league_id = x.league_id where x.user_id = a and y.user_id = b)
$$;

-- the phone is the master copy of "I'm going": it sends the whole list of current and coming weekends
create or replace function public.sync_going(p_list jsonb) returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not exists (select 1 from public.profiles where id = uid) then return; end if;
  if jsonb_typeof(p_list) <> 'array' or jsonb_array_length(p_list) > 100 then raise exception 'Bad list' using errcode = '22023'; end if;
  delete from public.going where user_id = uid;
  insert into public.going(user_id, t, ev)
    select uid, x->>'t', (x->>'d')::date from jsonb_array_elements(p_list) x
    where (x->>'t') ~ '^[a-z0-9-]{2,60}$' and (x->>'d') ~ '^\d{4}-\d{2}-\d{2}$'
    on conflict do nothing;
end $$;
create or replace function public.friends_going() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'share', coalesce((select share_going from public.profiles where id = auth.uid()), true),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('t', g.t, 'd', g.ev, 'id', g.user_id, 'n', p.display_name) order by g.ev, lower(p.display_name))
                      from public.going g join public.profiles p on p.id = g.user_id
                      where p.share_going and g.ev >= current_date - 7 and public._friends_with(auth.uid(), g.user_id)), '[]'::jsonb))
$$;
create or replace function public.set_share_going(p_on boolean) returns void language sql security definer set search_path = public as $$
  update public.profiles set share_going = p_on where id = auth.uid()
$$;

create or replace function public.react(p_to uuid, p_kind text, p_ref text, p_emoji text) returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if p_to = uid or not public._can_react(uid, p_to) then raise exception 'You can react to friends and league members' using errcode = '42501'; end if;
  if coalesce(p_emoji, '') = '' then delete from public.reactions where from_user = uid and to_user = p_to and kind = p_kind and ref = p_ref; return; end if;
  if (select count(*) from public.reactions where from_user = uid and created_at > now() - interval '1 day') >= 200 then raise exception 'Try again tomorrow' using errcode = '22023'; end if;
  insert into public.reactions(from_user, to_user, kind, ref, emoji) values (uid, p_to, p_kind, p_ref, p_emoji)
    on conflict (from_user, to_user, kind, ref) do update set emoji = excluded.emoji, created_at = now();
end $$;
-- the reactions on one weekend's picks, or one stamp, for me and the people I can see
create or replace function public.reactions_on(p_kind text, p_ref text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('to', r.to_user, 'e', r.emoji, 'n', p.display_name, 'mine', r.from_user = auth.uid())), '[]'::jsonb)
  from public.reactions r join public.profiles p on p.id = r.from_user
  where r.kind = p_kind and r.ref = p_ref and (r.to_user = auth.uid() or public._can_react(auth.uid(), r.to_user))
$$;
-- what people have sent me lately (shown on the Account screen)
create or replace function public.my_reactions() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x->>'at' desc), '[]'::jsonb) from (
    select jsonb_build_object('n', p.display_name, 'e', r.emoji, 'kind', r.kind, 'ref', r.ref, 'at', r.created_at) as x
    from public.reactions r join public.profiles p on p.id = r.from_user
    where r.to_user = auth.uid() and r.created_at > now() - interval '30 days'
    order by r.created_at desc limit 20) s
$$;

revoke all on function public._friends_with(uuid, uuid), public._can_react(uuid, uuid), public.sync_going(jsonb), public.friends_going(), public.set_share_going(boolean),
  public.react(uuid, text, text, text), public.reactions_on(text, text), public.my_reactions() from public, anon, authenticated;
grant execute on function public.sync_going(jsonb), public.friends_going(), public.set_share_going(boolean), public.react(uuid, text, text, text),
  public.reactions_on(text, text), public.my_reactions() to authenticated;

-- ---------- Block a player ----------
-- Paste the whole block into the Supabase SQL Editor (safe to run again). Run it AFTER leagues.sql and social.sql, and again if
-- either of those is ever re-run (they would bring back the versions of these functions that ignore blocks).
-- Also here: is_tester(). A block works both ways: neither person sees the other in search, leaderboards, leagues, reactions or requests. The other person is not told.
create table if not exists public.blocks (
  blocker    uuid not null references auth.users(id) on delete cascade,
  blocked    uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked)
);
alter table public.blocks enable row level security;
revoke all on public.blocks from anon, authenticated;

create or replace function public._blocked(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.blocks k where (k.blocker = a and k.blocked = b) or (k.blocker = b and k.blocked = a))
$$;

create or replace function public.block_user(p_user uuid) returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if p_user = uid or not exists (select 1 from public.profiles where id = p_user) then raise exception 'No such player' using errcode = '22023'; end if;
  if (select count(*) from public.blocks where blocker = uid) >= 500 then raise exception 'Your block list is full' using errcode = '54000'; end if;
  -- leagues you own: they come out (asked before the block row exists, so the owner is read normally)
  delete from public.league_members m where m.user_id = p_user and public._league_owner(m.league_id) = uid;
  insert into public.blocks(blocker, blocked) values (uid, p_user) on conflict do nothing;
  delete from public.friendships where user_a = least(uid, p_user) and user_b = greatest(uid, p_user);
  delete from public.friend_requests where (from_user = uid and to_user = p_user) or (from_user = p_user and to_user = uid);
  delete from public.race_tags where (from_user = uid and to_user = p_user) or (from_user = p_user and to_user = uid);
  delete from public.reactions where (from_user = uid and to_user = p_user) or (from_user = p_user and to_user = uid);
  delete from public.notifications where user_id = uid and data->>'from' = p_user::text;
end $$;

create or replace function public.unblock_user(p_user uuid) returns void language sql security definer set search_path = public as $$
  delete from public.blocks where blocker = auth.uid() and blocked = p_user
$$;
create or replace function public.my_blocks() returns table (id uuid, display_name text) language sql stable security definer set search_path = public as $$
  select p.id, p.display_name from public.blocks k join public.profiles p on p.id = k.blocked where k.blocker = auth.uid() order by lower(p.display_name)
$$;
revoke all on function public._blocked(uuid, uuid), public.block_user(uuid), public.unblock_user(uuid), public.my_blocks() from public, anon, authenticated;
grant execute on function public.block_user(uuid), public.unblock_user(uuid), public.my_blocks() to authenticated;

-- the existing functions, now honouring blocks (their permissions are unchanged)

create or replace function public._request_friend(uid uuid, other uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare oname text; myname text; req public.friend_requests;
begin
  select display_name into myname from public.profiles where id = uid;
  if myname is null then raise exception 'Choose a display name first' using errcode = '22023'; end if;
  select display_name into oname from public.profiles where id = other;
  if oname is null then raise exception 'No such player' using errcode = '22023'; end if;
  if other = uid then raise exception 'That is you' using errcode = '22023'; end if;
  if exists (select 1 from public.blocks where blocker = uid and blocked = other) then raise exception 'You blocked this player. Unblock them first.' using errcode = '22023'; end if;
  if public._blocked(uid, other) then return jsonb_build_object('status', 'sent', 'name', oname); end if;   -- they blocked you: looks sent, nothing happens
  if exists (select 1 from public.friendships where user_a = least(uid, other) and user_b = greatest(uid, other)) then
    return jsonb_build_object('status', 'already_friends', 'name', oname);
  end if;
  if exists (select 1 from public.friend_requests where from_user = other and to_user = uid and status = 'pending') then
    insert into public.friendships(user_a, user_b) values (least(uid, other), greatest(uid, other)) on conflict do nothing;
    delete from public.friend_requests where (from_user = other and to_user = uid) or (from_user = uid and to_user = other);
    insert into public.notifications(user_id, type, data) values (other, 'friend_accepted', jsonb_build_object('from', uid, 'name', myname));
    return jsonb_build_object('status', 'friends', 'name', oname);
  end if;
  select * into req from public.friend_requests where from_user = uid and to_user = other;
  if found then
    if req.status = 'pending' then return jsonb_build_object('status', 'already_sent', 'name', oname); end if;
    if req.created_at > now() - interval '7 days' then raise exception 'That request was declined. Try again in a week.' using errcode = '22023'; end if;
    update public.friend_requests set status = 'pending', created_at = now() where from_user = uid and to_user = other;
  else
    if (select count(*) from public.friend_requests where from_user = uid and status = 'pending') >= 20 then raise exception 'You have 20 requests waiting. Cancel one first.' using errcode = '22023'; end if;
    insert into public.friend_requests(from_user, to_user) values (uid, other);
  end if;
  insert into public.notifications(user_id, type, data) values (other, 'friend_request', jsonb_build_object('from', uid, 'name', myname));
  return jsonb_build_object('status', 'sent', 'name', oname);
end $$;

create or replace function public.search_players(p_q text) returns table (id uuid, display_name text, relation text)
language sql stable security definer set search_path = public as $$
  select p.id, p.display_name,
         case when exists (select 1 from public.friendships f where f.user_a = least(auth.uid(), p.id) and f.user_b = greatest(auth.uid(), p.id)) then 'friend'
              when exists (select 1 from public.friend_requests r where r.from_user = auth.uid() and r.to_user = p.id and r.status = 'pending') then 'sent'
              when exists (select 1 from public.friend_requests r where r.from_user = p.id and r.to_user = auth.uid() and r.status = 'pending') then 'incoming'
              else 'none' end
  from public.profiles p
  where auth.uid() is not null and p.id <> auth.uid() and p.show_global and not public._blocked(auth.uid(), p.id) and char_length(replace(replace(lower(btrim(p_q)), '%', ''), '_', '')) >= 3
    and lower(p.display_name) like '%' || replace(replace(lower(btrim(p_q)), '%', ''), '_', '') || '%'
  order by (lower(p.display_name) like lower(btrim(p_q)) || '%') desc, lower(p.display_name) limit 10
$$;

create or replace function public.leaderboard(p_scope text, p_year int, p_series text default null, p_game text default null)
returns table (rank bigint, user_id uuid, display_name text, points bigint, possible bigint, weekends bigint, winners bigint, is_me boolean)
language sql stable security definer set search_path = public as $$
  with ids as (
    select auth.uid() as uid
  ), pool as (
    select p.id, p.display_name from public.profiles p, ids
    where (p_scope = 'global' and (p.show_global or p.id = ids.uid))
       and not public._blocked(ids.uid, p.id)
       or (p_scope = 'friends' and (p.id = ids.uid or exists (select 1 from public.friendships f where (f.user_a = ids.uid and f.user_b = p.id) or (f.user_b = ids.uid and f.user_a = p.id))))
  ), tot as (
    select pool.id, pool.display_name,
           coalesce(sum(s.pts), 0) as points, coalesce(sum(s.mx), 0) as possible,
           count(distinct s.game_key) as weekends,
           coalesce(sum(case when s.won_class then 1 else 0 end), 0) as winners
    from pool left join public.pick_scores s on s.user_id = pool.id and s.yr = p_year
         and (p_series is null or s.series = p_series) and (p_game is null or s.game_key = p_game)
    group by pool.id, pool.display_name
    having (p_scope = 'friends') or count(s.game_key) > 0
  ), ranked as (
    select dense_rank() over (order by points desc) as rank, id, display_name, points, possible, weekends, winners from tot
  )
  select r.rank, r.id, r.display_name, r.points, r.possible, r.weekends, r.winners, (r.id = (select uid from ids)) as is_me
  from ranked r where r.rank <= 100 or r.id = (select uid from ids) order by r.rank, lower(r.display_name)
$$;

create or replace function public.passport_of(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); r jsonb;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'Player not found' using errcode = '22023'; end if;
  if public._blocked(uid, p_user) then raise exception 'This passport is private' using errcode = '42501'; end if;
  if p_user <> uid
     and not exists (select 1 from public.friendships f where (f.user_a = uid and f.user_b = p_user) or (f.user_b = uid and f.user_a = p_user))
     and not exists (select 1 from public.profiles where id = p_user and show_global) then
    raise exception 'This passport is private' using errcode = '42501';
  end if;
  select jsonb_build_object('id', p.id, 'name', p.display_name, 'stamps', coalesce(s.stamps, '[]'::jsonb), 'unlocked', coalesce(s.unlocked, '{}'::jsonb))
    into r from public.profiles p left join public.passports s on s.user_id = p.id where p.id = p_user;
  return r;
end $$;

create or replace function public.avatars_of(p_ids uuid[]) returns table (id uuid, avatar text, photo_v bigint)
language sql stable security definer set search_path = public as $$
  select p.id, p.avatar,
         case when p.id = auth.uid() or exists (select 1 from public.friendships f where (f.user_a = auth.uid() and f.user_b = p.id) or (f.user_b = auth.uid() and f.user_a = p.id)) then p.photo_v end
  from public.profiles p where auth.uid() is not null and p.id = any (p_ids[1:200]) and not public._blocked(auth.uid(), p.id)
$$;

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
    where m.league_id = p_league and not public._blocked(auth.uid(), m.user_id)
    group by m.user_id, p.display_name
  )
  select dense_rank() over (order by points desc), user_id, display_name, points, possible, weekends, winners from tot
$$;

create or replace function public.league_picks(p_league uuid, p_game text) returns table (user_id uuid, display_name text, cls text, slot smallint, car text)
language sql stable security definer set search_path = public as $$
  select k.user_id, p.display_name, k.cls, k.slot, k.car
  from public.picks k join public.profiles p on p.id = k.user_id join public.games g on g.game_key = k.game_key
  where public._league_member(p_league, auth.uid()) and public._league_member(p_league, k.user_id)
    and k.game_key = p_game and now() >= g.race_start and not public._blocked(auth.uid(), k.user_id)
  order by lower(p.display_name), k.cls, k.slot
$$;

create or replace function public.join_league(p_code text) returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); l public.leagues;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not exists (select 1 from public.profiles where id = uid) then raise exception 'Choose your name first' using errcode = '22023'; end if;
  select * into l from public.leagues where code = upper(btrim(p_code)) for update;
  if l.id is null then raise exception 'No league with that code' using errcode = '22023'; end if;
  if public._blocked(uid, public._league_owner(l.id)) then raise exception 'No league with that code' using errcode = '22023'; end if;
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

create or replace function public._can_react(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select not public._blocked(a, b) and (public._friends_with(a, b) or exists (select 1 from public.league_members x join public.league_members y on y.league_id = x.league_id where x.user_id = a and y.user_id = b))
$$;

create or replace function public.reactions_on(p_kind text, p_ref text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('to', r.to_user, 'e', r.emoji, 'n', p.display_name, 'mine', r.from_user = auth.uid())), '[]'::jsonb)
  from public.reactions r join public.profiles p on p.id = r.from_user
  where r.kind = p_kind and r.ref = p_ref and not public._blocked(auth.uid(), r.from_user) and (r.to_user = auth.uid() or public._can_react(auth.uid(), r.to_user))
$$;

create or replace function public.my_reactions() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x->>'at' desc), '[]'::jsonb) from (
    select jsonb_build_object('n', p.display_name, 'e', r.emoji, 'kind', r.kind, 'ref', r.ref, 'at', r.created_at) as x
    from public.reactions r join public.profiles p on p.id = r.from_user
    where r.to_user = auth.uid() and not public._blocked(auth.uid(), r.from_user) and r.created_at > now() - interval '30 days'
    order by r.created_at desc limit 20) s
$$;

-- testers (the league_testers list) may unlock the developer tools in the phone apps
create or replace function public.is_tester() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.league_testers where user_id = auth.uid())
$$;
revoke all on function public.is_tester() from public, anon;
grant execute on function public.is_tester() to authenticated;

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

---------------------------------------------------------------- owner stats page (copy of supabase/stats.sql)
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

-- Timer logs: pg_cron writes a line per run and never deletes any (about 1,700 a day). Keep 7 days.
do $$ begin
  perform cron.schedule('timer-log-cleanup', '40 9 * * *', $cron$ delete from cron.job_run_details where start_time < now() - interval '7 days' $cron$);
exception when others then raise notice 'timer-log-cleanup not scheduled: %', sqlerrm;
end $$;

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

---------------------------------------------------------------- trial.sql
-- The key of the page on trial (js/trial.js, data/trial.bin): testers only (public.league_testers), null for everyone else.
-- The key itself is in private.config, name trial_key; it is never written in this repository.
create or replace function public.trial_key() returns text language sql stable security definer set search_path = public as $$
  select value from private.config where key = 'trial_key' and exists (select 1 from public.league_testers where user_id = auth.uid())
$$;
revoke all on function public.trial_key() from public, anon;
grant execute on function public.trial_key() to authenticated;

---------------------------------------------------------------- hardening.sql
-- Table permissions, Dec 28 2026: the app writes only through functions, so the write permissions Supabase hands out by default are taken away as a second lock
-- behind row level security. Copy of this file at the end of schema.sql. Safe to run again; run it LAST. A new table that the app reads directly needs its own grant.
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated using (id = auth.uid());
revoke insert, update, delete, truncate, references, trigger on all tables in schema public from anon, authenticated;
grant update (display_name, show_global, avatar, photo_v) on public.profiles to authenticated;
revoke select on all tables in schema public from anon;
grant select on public.games to anon;
revoke select on public.feedback, public.usage_events, public.reports, public.name_blocklist from authenticated;
