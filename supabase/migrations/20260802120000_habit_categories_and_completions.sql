-- Citrin: habit categories, plus per-day completion history.
--
-- `habits.last_completed_at` only remembers the most recent tick, so a month
-- view can't be drawn from it. `habit_completions` stores one row per day a
-- habit was done and becomes the source of truth; the columns on `habits`
-- stay as a denormalised mirror for the first server render.

/* -------------------------------------------------------------------------- */
/*                                 Categories                                 */
/* -------------------------------------------------------------------------- */

create type public.habit_category as enum ('mind', 'body', 'craft', 'spirit');

alter table public.habits
  add column category public.habit_category not null default 'craft';

/* -------------------------------------------------------------------------- */
/*                             Completion history                             */
/* -------------------------------------------------------------------------- */

-- `day` is a plain date, resolved in the user's local timezone before it ever
-- reaches Postgres. Storing an instant here would reopen the "which midnight?"
-- question on every read.
create table public.habit_completions (
  habit_id uuid not null references public.habits (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),
  -- One tick per habit per day; the PK is also the lookup index.
  primary key (habit_id, day)
);

-- The read pattern is "every completion of mine since <date>", for the grid.
create index habit_completions_user_id_day_idx
  on public.habit_completions (user_id, day desc);

alter table public.habit_completions enable row level security;

create policy "Users can read their own completions"
  on public.habit_completions for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Owning the completion row isn't enough: the habit it points at has to be
-- yours too, or a caller could hang rows off someone else's habit.
create policy "Users can create their own completions"
  on public.habit_completions for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.habits h
      where h.id = habit_id and h.user_id = (select auth.uid())
    )
  );

create policy "Users can update their own completions"
  on public.habit_completions for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.habits h
      where h.id = habit_id and h.user_id = (select auth.uid())
    )
  );

create policy "Users can delete their own completions"
  on public.habit_completions for delete
  to authenticated
  using ((select auth.uid()) = user_id);

/* -------------------------------------------------------------------------- */
/*                                  Backfill                                  */
/* -------------------------------------------------------------------------- */

-- Only the last tick of each habit survives in the old schema, and its local
-- day is unknowable now, so UTC is the best available guess. Earlier days of
-- an in-flight streak are simply lost — they were never recorded.
insert into public.habit_completions (habit_id, user_id, day)
select id, user_id, (last_completed_at at time zone 'utc')::date
from public.habits
where last_completed_at is not null
on conflict (habit_id, day) do nothing;
