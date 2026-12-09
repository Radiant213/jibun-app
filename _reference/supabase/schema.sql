-- Skema PostgreSQL Supabase untuk Nadi (Multi-user + Fitur Sosial).
-- Jalankan di SQL Editor Supabase. Semua tabel dikunci per user via RLS.

-- 1. Profil user & pengaturan privasi stat sosial
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  display_name text not null default '',
  avatar_url text default '',
  status_text text default '',
  share_stats boolean not null default true,
  share_workout boolean not null default true,
  share_snbt boolean not null default true,
  share_tasks boolean not null default true,
  created_at timestamptz default now()
);

-- 2. Relasi pertemanan (pending / accepted)
create table if not exists friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null default auth.uid() references profiles(id) on delete cascade,
  addressee_id uuid not null references profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted')),
  created_at timestamptz default now(),
  unique (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);

-- 3. Ringkasan stat bulanan yang bisa dibagikan ke teman (sesuai toggle privasi)
create table if not exists user_stats (
  user_id uuid primary key default auth.uid() references profiles(id) on delete cascade,
  streak int not null default 0,
  monthly_workouts int not null default 0,
  monthly_snbt_days int not null default 0,
  monthly_study_minutes int not null default 0,
  tasks_done int not null default 0,
  latest_tryout int,
  updated_at timestamptz default now()
);

-- 3b. Penyimpanan sinkronisasi per-key (dipakai langsung oleh useStore untuk real-time sync)
create table if not exists user_data (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key text not null,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

-- 4. Data pribadi per user
create table if not exists tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  category text not null check (category in ('Sekolah','SNBT','Proyek')),
  deadline timestamptz not null,
  description text default '',
  status text not null default 'todo' check (status in ('todo','progress','done')),
  created_at timestamptz default now()
);

create table if not exists daily_logs (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null,
  workout boolean not null default false,
  snbt boolean not null default false,
  rest boolean not null default false,
  primary key (user_id, day)
);

create table if not exists transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null default current_date,
  amount bigint not null check (amount > 0),
  type text not null check (type in ('in','out')),
  category text not null,
  note text default ''
);

create table if not exists routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  time time not null,
  title text not null,
  days smallint[] not null
);

create table if not exists goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  note text default '',
  progress smallint not null default 0 check (progress between 0 and 100)
);

create table if not exists workout_programs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  target text default ''
);

create table if not exists workout_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null default current_date,
  program text default '',
  exercise text not null,
  sets int not null default 0,
  reps int not null default 0,
  weight numeric not null default 0
);

create table if not exists calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null,
  time text default '',
  title text not null,
  note text default ''
);

create table if not exists study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null default current_date,
  minutes int not null check (minutes > 0),
  subject text not null,
  note text default ''
);

create table if not exists tryout_scores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null default current_date,
  title text not null,
  score int not null,
  target int not null default 650,
  note text default ''
);

create table if not exists quick_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  content text default '',
  tag text not null default 'Umum',
  pinned boolean not null default false,
  created_at timestamptz default now()
);

-- RLS untuk tabel data pribadi
do $$
declare t text;
begin
  foreach t in array array[
    'tasks','daily_logs','transactions','routines','goals',
    'workout_programs','workout_entries','calendar_events',
    'study_sessions','tryout_scores','quick_notes'
  ]
  loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "own rows" on %I', t);
    execute format('create policy "own rows" on %I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- RLS untuk profiles, friendships, dan user_stats
alter table profiles enable row level security;
drop policy if exists "profiles readable by authenticated" on profiles;
create policy "profiles readable by authenticated" on profiles
  for select to authenticated using (true);
drop policy if exists "own profile write" on profiles;
create policy "own profile write" on profiles
  for all using (id = auth.uid()) with check (id = auth.uid());

alter table friendships enable row level security;
drop policy if exists "own friendships" on friendships;
drop policy if exists "own friendships select" on friendships;
create policy "own friendships select" on friendships
  for select to authenticated using (requester_id = auth.uid() or addressee_id = auth.uid());
drop policy if exists "own friendships insert" on friendships;
create policy "own friendships insert" on friendships
  for insert to authenticated with check (requester_id = auth.uid());
drop policy if exists "own friendships update" on friendships;
create policy "own friendships update" on friendships
  for update to authenticated using (requester_id = auth.uid() or addressee_id = auth.uid());
drop policy if exists "own friendships delete" on friendships;
create policy "own friendships delete" on friendships
  for delete to authenticated using (requester_id = auth.uid() or addressee_id = auth.uid());

alter table user_data enable row level security;
drop policy if exists "own user_data" on user_data;
create policy "own user_data" on user_data
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Aktifkan Realtime untuk sinkronisasi langsung antar tab/perangkat & teman
do $$
begin
  alter publication supabase_realtime add table user_data;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table user_stats;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table friendships;
exception when duplicate_object then null;
end $$;

alter table user_stats enable row level security;
drop policy if exists "own stats write" on user_stats;
create policy "own stats write" on user_stats
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "friends can read shared stats" on user_stats;
create policy "friends can read shared stats" on user_stats
  for select to authenticated using (
    user_id = auth.uid()
    or (
      exists (
        select 1 from profiles p where p.id = user_stats.user_id and p.share_stats = true
      )
      and exists (
        select 1 from friendships f
        where f.status = 'accepted'
          and ((f.requester_id = auth.uid() and f.addressee_id = user_stats.user_id)
            or (f.addressee_id = auth.uid() and f.requester_id = user_stats.user_id))
      )
    )
  );
