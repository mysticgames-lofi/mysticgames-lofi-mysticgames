-- Mystic Games leaderboard schema for Supabase.
--
-- How to run: Supabase dashboard -> SQL Editor -> New query -> paste this
-- whole file -> Run. It is safe to run again; it only adds what is missing
-- and refreshes the functions and policies.
--
-- What it sets up:
--   profiles  one row per logged-in player (leaderboard name + avatar)
--   scores    every score a logged-in player submits
--   get_leaderboard(game, period, limit)  public, read-only ranking
--
-- Playing never needs an account. Only submitting a score does.

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  username    text not null
              check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  avatar_url  text,
  created_at  timestamptz not null default now()
);

create unique index if not exists profiles_username_lower_idx
  on public.profiles (lower(username));

alter table public.profiles enable row level security;

drop policy if exists "Profiles are public" on public.profiles;
create policy "Profiles are public"
  on public.profiles for select
  to anon, authenticated
  using (true);

drop policy if exists "Players edit their own profile" on public.profiles;
create policy "Players edit their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Only the leaderboard name can be changed from the website.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant update (username) on public.profiles to authenticated;

-- Give every new account a profile with a default name like yeti_3f9a1c.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, username, avatar_url)
  values (
    new.id,
    'yeti_' || substr(replace(new.id::text, '-', ''), 1, 6),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Accounts made before this script ran get a profile too.
insert into public.profiles (id, username, avatar_url)
select u.id,
       'yeti_' || substr(replace(u.id::text, '-', ''), 1, 6),
       coalesce(u.raw_user_meta_data ->> 'avatar_url', u.raw_user_meta_data ->> 'picture')
from auth.users u
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Scores
-- ---------------------------------------------------------------------------
create table if not exists public.scores (
  id           bigint generated always as identity primary key,
  user_id      uuid not null default auth.uid()
               references public.profiles (id) on delete cascade,
  game         text not null check (game in ('surf', 'moon', 'obby')),
  score        integer not null check (score between 0 and 10000000),
  duration_ms  integer check (duration_ms between 0 and 86400000),
  created_at   timestamptz not null default now()
);

-- Databases made before Road to 100B and Speed Obby: let the scores table take the new games too.
alter table public.scores drop constraint if exists scores_game_check;
alter table public.scores add constraint scores_game_check check (game in ('surf', 'moon', 'obby'));

create index if not exists scores_game_score_idx
  on public.scores (game, score desc, created_at);
create index if not exists scores_user_created_idx
  on public.scores (user_id, created_at desc);

alter table public.scores enable row level security;

drop policy if exists "Players submit their own scores" on public.scores;
create policy "Players submit their own scores"
  on public.scores for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Players read their own scores" on public.scores;
create policy "Players read their own scores"
  on public.scores for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Nobody can edit or delete scores from the website, and anonymous visitors
-- cannot touch the table at all. The public ranking goes through
-- get_leaderboard() below.
revoke all on public.scores from anon, authenticated;
grant select on public.scores to authenticated;
grant insert (game, score, duration_ms) on public.scores to authenticated;

-- Basic spam guard: one score every 5 seconds per player.
create or replace function public.scores_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.scores s
    where s.user_id = new.user_id
      and s.created_at > now() - interval '5 seconds'
  ) then
    raise exception 'Too many scores, slow down a little.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists scores_rate_limit on public.scores;
create trigger scores_rate_limit
  before insert on public.scores
  for each row execute function public.scores_rate_limit();

-- ---------------------------------------------------------------------------
-- Public leaderboard: best score per player
--   p_period: 'day' (since 00:00 UTC), 'week' (last 7 days) or 'all'
-- ---------------------------------------------------------------------------
create or replace function public.get_leaderboard(
  p_game   text default 'surf',
  p_period text default 'all',
  p_limit  integer default 50
)
returns table (rank bigint, username text, avatar_url text, score integer, achieved_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  with best as (
    select distinct on (s.user_id)
           s.user_id, s.score, s.created_at
    from public.scores s
    where s.game = p_game
      and s.created_at >= case p_period
            when 'day'  then date_trunc('day', now())
            when 'week' then now() - interval '7 days'
            else '-infinity'::timestamptz
          end
    order by s.user_id, s.score desc, s.created_at asc
  )
  select rank() over (order by b.score desc),
         p.username,
         p.avatar_url,
         b.score,
         b.created_at
  from best b
  join public.profiles p on p.id = b.user_id
  order by b.score desc, b.created_at asc
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

revoke all on function public.get_leaderboard(text, text, integer) from public;
grant execute on function public.get_leaderboard(text, text, integer) to anon, authenticated;

-- Internal trigger functions are not callable from the website.
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.scores_rate_limit() from public, anon, authenticated;
