-- ============================================================
-- ANT — схема Supabase + Row Level Security
-- Выполнить в Supabase SQL Editor (или psql) от имени postgres.
-- Политика: каждый юзер видит и правит только своих агентов;
-- библиотека скиллов публична на чтение, запись — автору.
-- ============================================================

create extension if not exists "pgcrypto";

-- ---------- профили ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id);

-- триггер: создавать профиль при регистрации
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- агенты ----------
create table if not exists public.agents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  emoji text not null default '🤖',
  tagline text not null default '',
  provider text not null default 'pollinations',
  model text not null default 'openai-fast',
  base_url text,
  temperature real not null default 0.7,
  max_tokens integer not null default 1200,
  skills jsonb not null default '[]'::jsonb,
  system_prompt text not null default '',
  config jsonb not null default '{}'::jsonb,
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists agents_owner_idx on public.agents(owner_id);
create index if not exists agents_public_idx on public.agents(is_public) where is_public;

alter table public.agents enable row level security;

create policy "agents_select_own" on public.agents
  for select using (auth.uid() = owner_id);
create policy "agents_insert_own" on public.agents
  for insert with check (auth.uid() = owner_id);
create policy "agents_update_own" on public.agents
  for update using (auth.uid() = owner_id);
create policy "agents_delete_own" on public.agents
  for delete using (auth.uid() = owner_id);

-- ---------- библиотека скиллов (общий маркетплейс) ----------
create table if not exists public.skills (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null,
  description text not null default '',
  kind text not null default 'core',
  spec jsonb not null default '{}'::jsonb,
  author_id uuid references auth.users(id) on delete set null,
  author_name text,
  installs integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists skills_slug_idx on public.skills(slug);

alter table public.skills enable row level security;

-- читать могут все (в том числе анонимы)
create policy "skills_read_all" on public.skills
  for select using (true);
-- писать может только автор (или service_role — он обходит RLS)
create policy "skills_insert_own" on public.skills
  for insert with check (auth.uid() = author_id);
create policy "skills_update_own" on public.skills
  for update using (auth.uid() = author_id);
create policy "skills_delete_own" on public.skills
  for delete using (auth.uid() = author_id);

-- ---------- установки скиллов ----------
create table if not exists public.skill_installs (
  user_id uuid not null references auth.users(id) on delete cascade,
  skill_id uuid not null references public.skills(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, skill_id)
);

alter table public.skill_installs enable row level security;

create policy "installs_select_own" on public.skill_installs
  for select using (auth.uid() = user_id);
create policy "installs_write_own" on public.skill_installs
  for insert with check (auth.uid() = user_id);
create policy "installs_delete_own" on public.skill_installs
  for delete using (auth.uid() = user_id);

-- ---------- анонимный доступ только на чтение библиотеки ----------
grant usage on schema public to anon, authenticated;
grant select on public.skills to anon, authenticated;
grant select, insert, update, delete on public.agents to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, delete on public.skill_installs to authenticated;
grant usage, select on all sequences in schema public to authenticated;
