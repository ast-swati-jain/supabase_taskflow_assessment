-- ============================================================================
-- Supabase Task Management App — Schema, Triggers, Helper Functions & RLS
-- ============================================================================
-- Run this entire script in your Supabase project's SQL Editor.
-- It is safe to re-run (uses IF NOT EXISTS / CREATE OR REPLACE / DROP POLICY IF EXISTS).

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Tables
-- ----------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique check (email = lower(email)),
  full_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 200),
  description text check (description is null or char_length(description) <= 2000),
  due_date date,
  status text not null default 'To do' check (status in ('To do', 'In progress', 'Done')),
  priority text not null default 'Medium' check (priority in ('Low', 'Medium', 'High')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.task_shares (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  shared_with_user_id uuid not null references public.profiles(id) on delete cascade,
  shared_by_user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint task_shares_unique_recipient unique (task_id, shared_with_user_id)
);

-- Indexes for common query patterns
create index if not exists idx_profiles_email on public.profiles (lower(email));
create index if not exists idx_tasks_owner_id on public.tasks (owner_id);
create index if not exists idx_tasks_status on public.tasks (status);
create index if not exists idx_task_shares_task_id on public.task_shares (task_id);
create index if not exists idx_task_shares_shared_with on public.task_shares (shared_with_user_id);

-- ----------------------------------------------------------------------------
-- 2. Profile Sync Trigger (auth.users -> public.profiles)
-- ----------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    lower(trim(coalesce(new.email, ''))),
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '')
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = coalesce(excluded.full_name, public.profiles.full_name);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill profiles for any auth.users created before this script ran
insert into public.profiles (id, email, full_name)
select
  u.id,
  lower(trim(coalesce(u.email, ''))),
  nullif(trim(coalesce(u.raw_user_meta_data ->> 'full_name', '')), '')
from auth.users u
where u.email is not null
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- 3. Business Rule Triggers on tasks & task_shares
-- ----------------------------------------------------------------------------

create or replace function public.set_task_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_tasks_set_updated_at on public.tasks;
create trigger trg_tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.set_task_updated_at();

-- Enforce column-level permissions on UPDATE:
-- Invited teammates can update ONLY `status` (plus automatic `updated_at`),
-- while only the task owner can modify title, description, due_date, priority, or owner_id.
create or replace function public.enforce_task_update_permissions()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null and auth.uid() <> old.owner_id then
    if new.id is distinct from old.id
      or new.owner_id is distinct from old.owner_id
      or new.title is distinct from old.title
      or new.description is distinct from old.description
      or new.due_date is distinct from old.due_date
      or new.priority is distinct from old.priority
      or new.created_at is distinct from old.created_at
    then
      raise exception 'Only the task owner can edit task details other than status'
        using errcode = '42501';
    end if;
  end if;

  if auth.uid() is not null and auth.uid() = old.owner_id and new.owner_id is distinct from old.owner_id then
    raise exception 'Task ownership cannot be reassigned'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_tasks_enforce_update_permissions on public.tasks;
create trigger trg_tasks_enforce_update_permissions
  before update on public.tasks
  for each row execute function public.enforce_task_update_permissions();

create or replace function public.prevent_self_share()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_id uuid;
begin
  select owner_id into v_owner_id
  from public.tasks
  where id = new.task_id;

  if v_owner_id is null then
    raise exception 'Task not found' using errcode = '23503';
  end if;

  if new.shared_with_user_id = v_owner_id then
    raise exception 'Cannot share a task with its owner' using errcode = '22023';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_task_shares_prevent_self_share on public.task_shares;
create trigger trg_task_shares_prevent_self_share
  before insert or update on public.task_shares
  for each row execute function public.prevent_self_share();

-- ----------------------------------------------------------------------------
-- 4. Security-Definer RLS Helper Functions (prevent cross-table RLS recursion)
-- ----------------------------------------------------------------------------

create or replace function public.is_task_owner(p_task_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.tasks t
    where t.id = p_task_id
      and t.owner_id = auth.uid()
  );
$$;

create or replace function public.is_task_shared_with(p_task_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.task_shares ts
    where ts.task_id = p_task_id
      and ts.shared_with_user_id = auth.uid()
  );
$$;

create or replace function public.can_view_profile(p_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    auth.uid() is not null
    and (
      p_profile_id = auth.uid()
      or exists (
        select 1
        from public.task_shares ts
        join public.tasks t on t.id = ts.task_id
        where (t.owner_id = auth.uid() and ts.shared_with_user_id = p_profile_id)
           or (ts.shared_with_user_id = auth.uid() and t.owner_id = p_profile_id)
           or (
             ts.shared_with_user_id = auth.uid()
             and exists (
               select 1
               from public.task_shares ts2
               where ts2.task_id = ts.task_id
                 and ts2.shared_with_user_id = p_profile_id
             )
           )
      )
    );
$$;

-- Exact-email lookup RPC so authenticated users can invite a teammate by email
-- without exposing the entire user directory to SELECT *.
create or replace function public.find_user_by_email(p_email text)
returns table (
  id uuid,
  email text,
  full_name text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_normalized text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  v_normalized := lower(trim(coalesce(p_email, '')));
  if v_normalized = '' then
    return;
  end if;

  return query
  select p.id, p.email, p.full_name
  from public.profiles p
  where p.email = v_normalized
  limit 1;
end;
$$;

revoke all on function public.is_task_owner(uuid) from public;
revoke all on function public.is_task_shared_with(uuid) from public;
revoke all on function public.can_view_profile(uuid) from public;
revoke all on function public.find_user_by_email(text) from public;

grant execute on function public.is_task_owner(uuid) to authenticated;
grant execute on function public.is_task_shared_with(uuid) to authenticated;
grant execute on function public.can_view_profile(uuid) to authenticated;
grant execute on function public.find_user_by_email(text) to authenticated;

-- ----------------------------------------------------------------------------
-- 5. Table Privileges & Row Level Security (RLS) Policies
-- ----------------------------------------------------------------------------

-- Explicit privileges ensure the Data API works even if "Grant API access to
-- new tables automatically" is unchecked in newer Supabase projects, while
-- keeping unauthenticated (`anon`) access completely revoked.
grant usage on schema public to authenticated;
revoke all on public.profiles, public.tasks, public.task_shares from anon;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.tasks to authenticated;
grant select, insert, delete on public.task_shares to authenticated;

alter table public.profiles enable row level security;
alter table public.tasks enable row level security;
alter table public.task_shares enable row level security;

-- Force RLS even for table owners if non-superuser roles apply
alter table public.profiles force row level security;
alter table public.tasks force row level security;
alter table public.task_shares force row level security;

-- Profiles policies
drop policy if exists "profiles_select_visible" on public.profiles;
create policy "profiles_select_visible"
  on public.profiles
  for select
  to authenticated
  using (public.can_view_profile(id));

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- Tasks policies
drop policy if exists "tasks_select_owner_or_shared" on public.tasks;
create policy "tasks_select_owner_or_shared"
  on public.tasks
  for select
  to authenticated
  using (
    owner_id = auth.uid()
    or public.is_task_shared_with(id)
  );

drop policy if exists "tasks_insert_owner_only" on public.tasks;
create policy "tasks_insert_owner_only"
  on public.tasks
  for insert
  to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "tasks_update_owner_or_shared" on public.tasks;
create policy "tasks_update_owner_or_shared"
  on public.tasks
  for update
  to authenticated
  using (
    owner_id = auth.uid()
    or public.is_task_shared_with(id)
  )
  with check (
    owner_id = auth.uid()
    or public.is_task_shared_with(id)
  );

drop policy if exists "tasks_delete_owner_only" on public.tasks;
create policy "tasks_delete_owner_only"
  on public.tasks
  for delete
  to authenticated
  using (owner_id = auth.uid());

-- Task Shares policies
drop policy if exists "task_shares_select_owner_or_recipient" on public.task_shares;
create policy "task_shares_select_owner_or_recipient"
  on public.task_shares
  for select
  to authenticated
  using (
    shared_with_user_id = auth.uid()
    or public.is_task_owner(task_id)
  );

drop policy if exists "task_shares_insert_owner_only" on public.task_shares;
create policy "task_shares_insert_owner_only"
  on public.task_shares
  for insert
  to authenticated
  with check (
    public.is_task_owner(task_id)
    and shared_by_user_id = auth.uid()
    and shared_with_user_id <> auth.uid()
  );

drop policy if exists "task_shares_delete_owner_only" on public.task_shares;
create policy "task_shares_delete_owner_only"
  on public.task_shares
  for delete
  to authenticated
  using (public.is_task_owner(task_id));

