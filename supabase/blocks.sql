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
