-- Citrin: habits table, owned per-user and locked down with RLS.

-- `gen_random_uuid()` is built into Postgres 13+, so no uuid-ossp extension
-- (which Supabase installs into the `extensions` schema, off the search path).
create table public.habits (
  id uuid primary key default gen_random_uuid(),
  -- Defaulting to auth.uid() means clients never have to send user_id.
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  created_at timestamptz not null default now(),
  completed_today boolean not null default false,
  streak_count integer not null default 0 check (streak_count >= 0),
  last_completed_at timestamptz
);

-- The only read pattern is "my habits, oldest first".
create index habits_user_id_created_at_idx on public.habits (user_id, created_at);

alter table public.habits enable row level security;

-- `(select auth.uid())` is evaluated once per statement instead of once per
-- row, which keeps the policies from dominating the query plan.

create policy "Users can read their own habits"
  on public.habits for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own habits"
  on public.habits for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own habits"
  on public.habits for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own habits"
  on public.habits for delete
  to authenticated
  using ((select auth.uid()) = user_id);
