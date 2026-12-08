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
