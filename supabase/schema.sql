-- ============================================================
-- GRID App — Supabase Schema
-- Ejecutar en: Supabase Dashboard → SQL Editor → New query
-- ============================================================

-- ── 1. Tabla de perfiles de usuario ──────────────────────────
create table if not exists public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  username     text not null unique,
  avatar_color text not null default '#5b5bff',
  xp           integer not null default 0,
  level        integer not null default 1,
  stats        jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- índice para búsqueda de username
create index if not exists profiles_username_idx on public.profiles(username);

-- ── 2. Tabla de scores globales ───────────────────────────────
create table if not exists public.scores (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  username     text not null,
  avatar_color text not null default '#5b5bff',
  mode         text not null,
  score        integer not null default 0,
  max_level    integer not null default 0,
  duration     integer not null default 0,
  created_at   timestamptz not null default now()
);

-- índices para queries del leaderboard
create index if not exists scores_mode_score_idx on public.scores(mode, score desc);
create index if not exists scores_user_id_idx    on public.scores(user_id);

-- ── 3. Row Level Security (RLS) ───────────────────────────────

-- Habilitar RLS en ambas tablas
alter table public.profiles enable row level security;
alter table public.scores   enable row level security;

-- PROFILES: cualquiera puede leer, solo el dueño puede modificar
create policy "profiles_select_all"
  on public.profiles for select
  using (true);

create policy "profiles_insert_own"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id);

-- SCORES: cualquiera puede leer, solo el dueño puede insertar
create policy "scores_select_all"
  on public.scores for select
  using (true);

create policy "scores_insert_own"
  on public.scores for insert
  with check (auth.uid() = user_id);

-- ── 4. Trigger: crear perfil automáticamente al registrarse ──
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, username, avatar_color)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', 'Jugador'),
    coalesce(new.raw_user_meta_data->>'avatar_color', '#5b5bff')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Adjuntar el trigger al evento de registro
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ── 5. Trigger: updated_at automático en profiles ────────────
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at
  before update on public.profiles
  for each row execute procedure public.set_updated_at();

-- ── 6. Vista: top scores por modo (útil para analytics) ──────
create or replace view public.leaderboard as
select
  mode,
  username,
  avatar_color,
  score,
  max_level,
  created_at,
  rank() over (partition by mode order by score desc) as rank
from public.scores;

-- ============================================================
-- ✅ Schema listo. Pasos siguientes en supabase.js:
--    1. Copia tu Project URL  → SUPABASE_URL
--    2. Copia tu anon key     → SUPABASE_ANON
-- ============================================================
