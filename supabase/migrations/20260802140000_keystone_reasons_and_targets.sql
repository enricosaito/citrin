-- Citrin: keystone habits, the reason behind each habit, and daily targets.
--
-- Three invariants live here rather than in the client, because a form is only
-- one of the ways rows can arrive:
--   1. at most one keystone per (user, category)
--   2. a keystone always states its reason
--   3. promoting a habit demotes whoever held the slot, atomically

/* -------------------------------------------------------------------------- */
/*                                   Habits                                   */
/* -------------------------------------------------------------------------- */

alter table public.habits
  add column is_keystone boolean not null default false,
  add column reason text,
  -- How many times a day counts as done. 1 for the ordinary case.
  add column target_count integer not null default 1;

alter table public.habits
  add constraint habits_target_count_range
    check (target_count between 1 and 50),

  add constraint habits_reason_length
    check (reason is null or char_length(btrim(reason)) between 1 and 280),

  -- Intentionality is the point of a keystone: no reason, no promotion.
  add constraint habits_keystone_requires_reason
    check (not is_keystone or (reason is not null and btrim(reason) <> ''));

-- The hard guarantee. A partial index costs nothing on the ~1 keystone row per
-- category and makes a second one impossible however it's written.
create unique index habits_one_keystone_per_category
  on public.habits (user_id, category)
  where is_keystone;

/*
 * The index alone would reject a second keystone with a constraint violation,
 * which is the wrong experience: promoting habit B in a category that already
 * has A clearly means "B is the keystone now". This trigger implements that
 * replacement in the same statement, so there's never a moment with two
 * keystones or none.
 *
 * The nested UPDATE re-enters this trigger with `new.is_keystone` false, so it
 * no-ops immediately — no recursion.
 */
create function public.demote_replaced_keystone()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.is_keystone then
    update public.habits
       set is_keystone = false
     where user_id = new.user_id
       and category = new.category
       and is_keystone
       and id <> new.id;
  end if;

  return new;
end;
$$;

create trigger habits_demote_replaced_keystone
  before insert or update of is_keystone, category on public.habits
  for each row execute function public.demote_replaced_keystone();

/* -------------------------------------------------------------------------- */
/*                            Completion history                              */
/* -------------------------------------------------------------------------- */

-- Repetitions of one habit on one day, rather than a row per tap. A habit-day
-- stays a single row, so the table grows with habits x days and the month grid
-- and score both stay one sequential scan. The cost is losing the clock time of
-- each individual rep, which nothing in the product asks for.
alter table public.habit_completions
  add column completed_count integer not null default 1;

alter table public.habit_completions
  add constraint habit_completions_count_positive
    check (completed_count between 1 and 50);

-- A day with zero reps is represented by the absence of a row, never by a zero.
