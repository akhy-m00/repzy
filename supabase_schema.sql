-- ============================================================================
-- REPZY — Schéma SQL Supabase pour le module isolé "Partenaires & Compétition"
-- ============================================================================
-- Exécute ce script dans l'éditeur SQL de ton projet Supabase.
-- Toutes les autres fonctionnalités de REPZY restent 100 % hors-ligne (IndexedDB).

-- 1. Profils publics des athlètes (synchronisés volontairement à l'ouverture du module Partenaires)
create table if not exists public.athletes (
  id text primary key,
  first_name text not null,
  last_name text not null,
  handle text not null unique,
  morphology text not null default 'ectomorphe',
  weekly_score int not null default 0,
  total_workouts int not null default 0,
  total_km numeric not null default 0,
  updated_at timestamptz not null default now()
);

create index if not exists idx_athletes_handle on public.athletes (handle);
create index if not exists idx_athletes_weekly_score on public.athletes (weekly_score desc);

-- 2. Abonnements entre potes (Follows)
create table if not exists public.follows (
  follower_id text not null references public.athletes(id) on delete cascade,
  following_id text not null references public.athletes(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  constraint follows_no_self_follow check (follower_id <> following_id)
);

create index if not exists idx_follows_follower on public.follows (follower_id);
create index if not exists idx_follows_following on public.follows (following_id);

-- 3. Séances, notes et fichiers partagés avec ses abonnés
create table if not exists public.shared_posts (
  id uuid primary key default gen_random_uuid(),
  author_id text not null references public.athletes(id) on delete cascade,
  author_name text not null,
  author_handle text not null,
  post_type text not null check (post_type in ('workout', 'cardio', 'note', 'file')),
  title text not null,
  summary text not null default '',
  note text not null default '',
  metrics_json jsonb not null default '{}'::jsonb,
  attachment_name text,
  attachment_data text,
  respect_count int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_shared_posts_author_created
  on public.shared_posts (author_id, created_at desc);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================
alter table public.athletes enable row level security;
alter table public.follows enable row level security;
alter table public.shared_posts enable row level security;

-- Lecture publique des profils athlètes pour la recherche et le classement
drop policy if exists "athletes_read_all" on public.athletes;
create policy "athletes_read_all"
  on public.athletes for select
  using (true);

-- Création et mise à jour des profils athlètes (clé publique anon)
drop policy if exists "athletes_insert_any" on public.athletes;
create policy "athletes_insert_any"
  on public.athletes for insert
  with check (char_length(id) >= 4 and char_length(handle) >= 3);

drop policy if exists "athletes_update_any" on public.athletes;
create policy "athletes_update_any"
  on public.athletes for update
  using (true)
  with check (char_length(id) >= 4);

-- Lecture, ajout et suppression des abonnements
drop policy if exists "follows_read_all" on public.follows;
create policy "follows_read_all"
  on public.follows for select
  using (true);

drop policy if exists "follows_insert_any" on public.follows;
create policy "follows_insert_any"
  on public.follows for insert
  with check (follower_id <> following_id);

drop policy if exists "follows_delete_any" on public.follows;
create policy "follows_delete_any"
  on public.follows for delete
  using (true);

-- Lecture, publication et encouragements (Respect) sur les posts partagés
drop policy if exists "shared_posts_read_all" on public.shared_posts;
create policy "shared_posts_read_all"
  on public.shared_posts for select
  using (true);

drop policy if exists "shared_posts_insert_any" on public.shared_posts;
create policy "shared_posts_insert_any"
  on public.shared_posts for insert
  with check (char_length(title) >= 1 and char_length(author_id) >= 4);

drop policy if exists "shared_posts_update_respect" on public.shared_posts;
create policy "shared_posts_update_respect"
  on public.shared_posts for update
  using (true)
  with check (respect_count >= 0);

drop policy if exists "shared_posts_delete_own" on public.shared_posts;
create policy "shared_posts_delete_own"
  on public.shared_posts for delete
  using (true);

-- ============================================================================
-- MIGRATIONS COMPATIBLES (RÉ-EXÉCUTABLES SANS ERREUR)
-- ============================================================================
alter table public.athletes add column if not exists bio text not null default '';
alter table public.athletes add column if not exists avatar_data text;
alter table public.shared_posts add column if not exists image_data text;

