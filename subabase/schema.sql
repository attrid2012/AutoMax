create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  industry text,
  role text,
  created_at timestamptz default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  title text not null,
  description text default '',
  priority text default 'Normal',
  status text default 'Pending',
  due_date date,
  created_at timestamptz default now()
);

create table if not exists public.automations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  name text not null,
  trigger_type text not null,
  action_type text not null,
  action_config jsonb default '{}'::jsonb,
  is_active boolean default true,
  created_at timestamptz default now()
);

create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  title text not null,
  detail text default '',
  created_at timestamptz default now()
);

alter table public.profiles enable row level security;
alter table public.tasks enable row level security;
alter table public.automations enable row level security;
alter table public.activity_logs enable row level security;

create policy "profile_select" on public.profiles
for select using (auth.uid() = id);

create policy "profile_insert" on public.profiles
for insert with check (auth.uid() = id);

create policy "profile_update" on public.profiles
for update using (auth.uid() = id);

create policy "tasks_own" on public.tasks
for all using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "automations_own" on public.automations
for all using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "activity_own" on public.activity_logs
for all using (auth.uid() = user_id)
with check (auth.uid() = user_id);
