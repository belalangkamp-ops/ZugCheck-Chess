-- ============================================================================
-- ZugCheck-Chess – Vollständiges, idempotentes Supabase-Setup (PostgreSQL + RLS + Realtime)
-- ============================================================================
-- Führe diese Datei vollständig im Supabase SQL-Editor aus.
-- Sie ist mehrfach ausführbar (idempotent) ohne Fehler und richtet in exakter
-- Reihenfolge ein:
--   1. Erweiterungen
--   2. Alle Tabellen & Indizes
--   3. Least-Privilege Schema- und Tabellen-Rechte (GRANT / REVOKE)
--   4. Row Level Security (RLS) & Policies
--   5. Trigger-Funktionen (inkl. automatischem Profil für Google OAuth / Signup)
--   6. RPC-Funktion für atomares Matchmaking
--   7. Supabase Realtime Publication (idempotent)
--   8. Schema-Cache-Reload für PostgREST
-- ============================================================================

-- 1. Erweiterungen
create extension if not exists pgcrypto;

-- ============================================================================
-- 2. Tabellen & Indizes (vor Funktionen/Triggern/Policies)
-- ============================================================================

-- 2.1 Profile (verknüpft mit auth.users)
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  elo integer not null default 1200 check (elo between 100 and 3500),
  games_played integer not null default 0 check (games_played >= 0),
  wins integer not null default 0 check (wins >= 0),
  losses integer not null default 0 check (losses >= 0),
  draws integer not null default 0 check (draws >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint username_format check (username ~ '^[A-Za-z0-9_.-]{3,24}$')
);

-- Kompatibilität: Falls public.profiles bereits aus einem früheren Projekt
-- (z. B. mit Spalte "id" statt "user_id") existiert, fehlende Spalten sicher nachrüsten
do $$
declare
  v_id_type text;
begin
  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'profiles'
      and column_name = 'user_id'
  ) then
    alter table public.profiles add column user_id uuid;

    select data_type into v_id_type
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'profiles'
      and column_name = 'id';

    if v_id_type = 'uuid' then
      execute 'update public.profiles set user_id = id where user_id is null';
    end if;
  end if;

  if not exists (
    select 1
    from public.profiles
    where user_id is null
  ) then
    alter table public.profiles alter column user_id set not null;
  end if;

  if not exists (
    select 1
    from pg_constraint con
    join pg_attribute att
      on att.attrelid = con.conrelid
     and att.attnum = con.conkey[1]
    where con.conrelid = 'public.profiles'::regclass
      and con.contype in ('p', 'u')
      and array_length(con.conkey, 1) = 1
      and att.attname = 'user_id'
  ) then
    alter table public.profiles add constraint profiles_user_id_unique unique (user_id);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and conname = 'profiles_user_id_fkey'
  ) and not exists (
    select 1
    from public.profiles p
    where p.user_id is not null
      and not exists (select 1 from auth.users u where u.id = p.user_id)
  ) then
    alter table public.profiles
      add constraint profiles_user_id_fkey
      foreign key (user_id) references auth.users(id) on delete cascade;
  end if;

  alter table public.profiles add column if not exists username text;
  alter table public.profiles add column if not exists elo integer not null default 1200;
  alter table public.profiles add column if not exists games_played integer not null default 0;
  alter table public.profiles add column if not exists wins integer not null default 0;
  alter table public.profiles add column if not exists losses integer not null default 0;
  alter table public.profiles add column if not exists draws integer not null default 0;
  alter table public.profiles add column if not exists created_at timestamptz not null default now();
  alter table public.profiles add column if not exists updated_at timestamptz not null default now();
end;
$$;

create unique index if not exists profiles_username_lower_uidx
  on public.profiles (lower(username));

-- 2.2 Freundschaften
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  friend_id uuid not null references public.profiles(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint friendships_no_self check (user_id <> friend_id),
  constraint friendships_unique_pair unique (user_id, friend_id)
);

create index if not exists friendships_user_idx
  on public.friendships (user_id);

-- 2.3 Matchmaking-Warteschlange
create table if not exists public.matchmaking_queue (
  user_id uuid primary key references public.profiles(user_id) on delete cascade,
  username text not null,
  elo integer not null default 1200,
  time_control text not null default '10+0'
    check (time_control in ('1+0', '3+2', '10+0', 'none')),
  joined_at timestamptz not null default now()
);

create index if not exists matchmaking_queue_tc_joined_idx
  on public.matchmaking_queue (time_control, joined_at asc);

-- 2.4 Online-Partien (inkl. Live-Zuschauer-Modus)
create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  white_id uuid not null references public.profiles(user_id) on delete cascade,
  black_id uuid not null references public.profiles(user_id) on delete cascade,
  white_username text not null,
  black_username text not null,
  pgn text not null default '',
  status text not null default 'active'
    check (status in ('active', 'finished', 'aborted')),
  current_turn char(1) not null default 'w'
    check (current_turn in ('w', 'b')),
  time_control text not null default '10+0'
    check (time_control in ('1+0', '3+2', '10+0', 'none')),
  white_time_ms integer,
  black_time_ms integer,
  draw_offer_by uuid references public.profiles(user_id) on delete set null,
  last_move_at timestamptz not null default now(),
  result text check (result in ('1-0', '0-1', '1/2-1/2') or result is null),
  result_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists games_live_idx
  on public.games (status, last_move_at desc);

-- 2.5 Direkte Freundes-Einladungen
create table if not exists public.game_invites (
  id uuid primary key default gen_random_uuid(),
  from_user_id uuid not null references public.profiles(user_id) on delete cascade,
  to_user_id uuid not null references public.profiles(user_id) on delete cascade,
  from_username text not null,
  time_control text not null default '10+0'
    check (time_control in ('1+0', '3+2', '10+0', 'none')),
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  game_id uuid references public.games(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint invites_no_self check (from_user_id <> to_user_id)
);

create index if not exists game_invites_to_pending_idx
  on public.game_invites (to_user_id, status, created_at desc);

-- 2.6 Persönliche App-Daten / Einstellungen (Key-Value pro Nutzer)
create table if not exists public.app_data (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null check (char_length(key) between 1 and 100),
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint app_data_user_key_unique unique (user_id, key)
);

-- ============================================================================
-- 3. Explizite Schema- und Tabellen-Rechte (Least-Privilege)
-- ============================================================================
grant usage on schema public to anon, authenticated;

-- Öffentliche Tabellen: anon darf nur lesend zugreifen (für Live-Zuschauer & Benutzernamen-Check)
revoke all on table public.profiles from public, anon, authenticated;
grant select on table public.profiles to anon;
grant select, insert, update on table public.profiles to authenticated;

revoke all on table public.games from public, anon, authenticated;
grant select on table public.games to anon;
grant select, insert, update on table public.games to authenticated;

-- Private Tabellen: keinerlei Rechte für anon, gezielte Rechte für authenticated
revoke all on table public.friendships from public, anon, authenticated;
grant select, insert, delete on table public.friendships to authenticated;

revoke all on table public.matchmaking_queue from public, anon, authenticated;
grant select, insert, update, delete on table public.matchmaking_queue to authenticated;

revoke all on table public.game_invites from public, anon, authenticated;
grant select, insert, update, delete on table public.game_invites to authenticated;

revoke all on table public.app_data from public, anon, authenticated;
grant select, insert, update, delete on table public.app_data to authenticated;

-- ============================================================================
-- 4. Row Level Security (RLS) & Policies
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.matchmaking_queue enable row level security;
alter table public.games enable row level security;
alter table public.game_invites enable row level security;
alter table public.app_data enable row level security;

-- profiles
drop policy if exists "profiles_select_all" on public.profiles;
create policy "profiles_select_all" on public.profiles
  for select using (true);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = user_id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- friendships
drop policy if exists "friendships_select_own" on public.friendships;
create policy "friendships_select_own" on public.friendships
  for select using (auth.uid() = user_id or auth.uid() = friend_id);

drop policy if exists "friendships_insert_own" on public.friendships;
create policy "friendships_insert_own" on public.friendships
  for insert with check (auth.uid() = user_id);

drop policy if exists "friendships_delete_own" on public.friendships;
create policy "friendships_delete_own" on public.friendships
  for delete using (auth.uid() = user_id);

-- matchmaking_queue
drop policy if exists "queue_select_own" on public.matchmaking_queue;
create policy "queue_select_own" on public.matchmaking_queue
  for select using (auth.uid() = user_id);

drop policy if exists "queue_insert_own" on public.matchmaking_queue;
create policy "queue_insert_own" on public.matchmaking_queue
  for insert with check (auth.uid() = user_id);

drop policy if exists "queue_update_own" on public.matchmaking_queue;
create policy "queue_update_own" on public.matchmaking_queue
  for update using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "queue_delete_own" on public.matchmaking_queue;
create policy "queue_delete_own" on public.matchmaking_queue
  for delete using (auth.uid() = user_id);

-- games (Zuschauer dürfen laufende & beendete Partien lesen)
drop policy if exists "games_select_all" on public.games;
create policy "games_select_all" on public.games
  for select using (true);

drop policy if exists "games_insert_participant" on public.games;
create policy "games_insert_participant" on public.games
  for insert with check (auth.uid() = white_id or auth.uid() = black_id);

drop policy if exists "games_update_participant" on public.games;
create policy "games_update_participant" on public.games
  for update using (auth.uid() = white_id or auth.uid() = black_id)
  with check (auth.uid() = white_id or auth.uid() = black_id);

-- game_invites
drop policy if exists "invites_select_involved" on public.game_invites;
create policy "invites_select_involved" on public.game_invites
  for select using (auth.uid() = from_user_id or auth.uid() = to_user_id);

drop policy if exists "invites_insert_sender" on public.game_invites;
create policy "invites_insert_sender" on public.game_invites
  for insert with check (auth.uid() = from_user_id);

drop policy if exists "invites_update_involved" on public.game_invites;
create policy "invites_update_involved" on public.game_invites
  for update using (auth.uid() = from_user_id or auth.uid() = to_user_id)
  with check (auth.uid() = from_user_id or auth.uid() = to_user_id);

drop policy if exists "invites_delete_sender" on public.game_invites;
create policy "invites_delete_sender" on public.game_invites
  for delete using (auth.uid() = from_user_id);

-- app_data (streng privat pro auth.uid())
drop policy if exists "app_data_select_own" on public.app_data;
create policy "app_data_select_own" on public.app_data
  for select using (auth.uid() = user_id);

drop policy if exists "app_data_insert_own" on public.app_data;
create policy "app_data_insert_own" on public.app_data
  for insert with check (auth.uid() = user_id);

drop policy if exists "app_data_update_own" on public.app_data;
create policy "app_data_update_own" on public.app_data
  for update using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "app_data_delete_own" on public.app_data;
create policy "app_data_delete_own" on public.app_data
  for delete using (auth.uid() = user_id);

-- ============================================================================
-- 5. Hilfsfunktionen & Trigger (updated_at + automatisches Profil bei OAuth/Signup)
-- ============================================================================
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_games_updated_at on public.games;
create trigger trg_games_updated_at
  before update on public.games
  for each row execute function public.set_updated_at();

drop trigger if exists trg_app_data_updated_at on public.app_data;
create trigger trg_app_data_updated_at
  before update on public.app_data
  for each row execute function public.set_updated_at();

-- Erstellt automatisch ein eindeutiges Profil bei neuer Registrierung (inkl. Google OAuth)
create or replace function public.handle_new_user_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_raw text;
  v_base text;
  v_candidate text;
  v_suffix integer := 0;
begin
  v_raw := coalesce(
    new.raw_user_meta_data ->> 'username',
    new.raw_user_meta_data ->> 'user_name',
    split_part(coalesce(new.email, 'spieler'), '@', 1),
    'spieler'
  );
  v_base := regexp_replace(v_raw, '[^A-Za-z0-9_.-]', '', 'g');
  if char_length(v_base) < 3 then
    v_base := 'spieler_' || substr(replace(new.id::text, '-', ''), 1, 6);
  end if;
  v_base := left(v_base, 19);
  v_candidate := v_base;

  while exists (
    select 1 from public.profiles where lower(username) = lower(v_candidate)
  ) loop
    v_suffix := v_suffix + 1;
    v_candidate := left(v_base, 19) || '_' || v_suffix::text;
  end loop;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'profiles'
      and column_name = 'id'
      and data_type = 'uuid'
  ) then
    execute 'insert into public.profiles (id, user_id, username, elo) values ($1, $1, $2, 1200) on conflict (user_id) do nothing'
      using new.id, v_candidate;
  else
    insert into public.profiles (user_id, username, elo)
    values (new.id, v_candidate, 1200)
    on conflict (user_id) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user_profile();

-- ============================================================================
-- 6. RPC-Funktion: Atomares Matchmaking
-- ============================================================================
create or replace function public.join_matchmaking_and_pair(
  p_time_control text default '10+0'
)
returns public.games
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me public.profiles%rowtype;
  v_opponent public.matchmaking_queue%rowtype;
  v_game public.games%rowtype;
  v_initial_ms integer;
  v_white_is_me boolean;
begin
  if auth.uid() is null then
    raise exception 'Nicht angemeldet';
  end if;

  if p_time_control not in ('1+0', '3+2', '10+0', 'none') then
    raise exception 'Ungültige Bedenkzeit: %', p_time_control;
  end if;

  select * into v_me from public.profiles where user_id = auth.uid();
  if not found then
    raise exception 'Kein Profil für den aktuellen Benutzer gefunden';
  end if;

  -- Veraltete Warteschlangeneinträge (> 10 Min.) bereinigen
  delete from public.matchmaking_queue
  where joined_at < now() - interval '10 minutes';

  -- Prüfe, ob bereits ein anderer Spieler mit gleicher Bedenkzeit wartet
  select * into v_opponent
  from public.matchmaking_queue
  where user_id <> auth.uid()
    and time_control = p_time_control
  order by joined_at asc
  limit 1
  for update skip locked;

  if found then
    v_initial_ms := case p_time_control
      when '1+0' then 60000
      when '3+2' then 180000
      when '10+0' then 600000
      else null
    end;

    v_white_is_me := random() < 0.5;

    insert into public.games (
      white_id,
      black_id,
      white_username,
      black_username,
      pgn,
      status,
      current_turn,
      time_control,
      white_time_ms,
      black_time_ms,
      last_move_at
    )
    values (
      case when v_white_is_me then v_me.user_id else v_opponent.user_id end,
      case when v_white_is_me then v_opponent.user_id else v_me.user_id end,
      case when v_white_is_me then v_me.username else v_opponent.username end,
      case when v_white_is_me then v_opponent.username else v_me.username end,
      '',
      'active',
      'w',
      p_time_control,
      v_initial_ms,
      v_initial_ms,
      now()
    )
    returning * into v_game;

    delete from public.matchmaking_queue
    where user_id in (auth.uid(), v_opponent.user_id);

    return v_game;
  end if;

  -- Kein Gegner da → selbst in die Warteschlange eintragen
  insert into public.matchmaking_queue (user_id, username, elo, time_control, joined_at)
  values (v_me.user_id, v_me.username, v_me.elo, p_time_control, now())
  on conflict (user_id) do update
    set time_control = excluded.time_control,
        username = excluded.username,
        elo = excluded.elo,
        joined_at = now();

  return null;
end;
$$;

revoke all on function public.join_matchmaking_and_pair(text) from public, anon;
grant execute on function public.join_matchmaking_and_pair(text) to authenticated;

-- ============================================================================
-- 7. Realtime Publication (idempotent)
-- ============================================================================
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'games'
  ) then
    alter publication supabase_realtime add table public.games;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'game_invites'
  ) then
    alter publication supabase_realtime add table public.game_invites;
  end if;
end;
$$;

-- ============================================================================
-- 8. PostgREST Schema-Cache sofort neu laden
-- ============================================================================
notify pgrst, 'reload schema';
