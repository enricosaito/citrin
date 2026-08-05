"use server"

import { revalidatePath } from "next/cache"

import { requireUser } from "@/lib/auth"
import {
  activeDayKey,
  HISTORY_WINDOW_DAYS,
  isDayKey,
  mirrorColumns,
  nextCount,
  normalizeDraft,
  normalizeTzOffset,
  shiftDay,
  validateDraft,
  type DayCounts,
  type DayKey,
  type HabitDraft,
} from "@/lib/habits"
import { createClient } from "@/lib/supabaseServer"

export type ActionResult = { error: string | null }

const OK: ActionResult = { error: null }

/*
 * RLS is what actually enforces ownership — every query below is scoped to
 * auth.uid() by the database. `requireUser()` is here so a signed-out call
 * fails fast and loudly instead of silently touching zero rows.
 *
 * The draft is re-validated here rather than trusted from the form: a server
 * action is a public endpoint, and the browser is not the only caller.
 */

export async function createHabit(draft: HabitDraft): Promise<ActionResult> {
  await requireUser()

  const invalid = validateDraft(draft)
  if (invalid) return { error: invalid }

  const { name, category, targetCount, isKeystone, reason } =
    normalizeDraft(draft)

  const supabase = await createClient()
  // user_id is filled in by the column's auth.uid() default, and the keystone
  // trigger demotes whoever currently holds the slot.
  const { error } = await supabase.from("habits").insert({
    name,
    category,
    target_count: targetCount,
    is_keystone: isKeystone,
    reason: reason || null,
  })

  if (error) return { error: error.message }

  revalidatePath("/")
  return OK
}

export async function updateHabit(
  id: string,
  draft: HabitDraft
): Promise<ActionResult> {
  await requireUser()

  const invalid = validateDraft(draft)
  if (invalid) return { error: invalid }

  const { name, category, targetCount, isKeystone, reason } =
    normalizeDraft(draft)

  const supabase = await createClient()
  const { error } = await supabase
    .from("habits")
    .update({
      name,
      category,
      target_count: targetCount,
      is_keystone: isKeystone,
      reason: reason || null,
    })
    .eq("id", id)

  if (error) return { error: error.message }

  revalidatePath("/")
  return OK
}

export async function deleteHabit(id: string): Promise<ActionResult> {
  await requireUser()

  const supabase = await createClient()
  // `habit_completions.habit_id` cascades, so the history goes with it.
  const { error } = await supabase.from("habits").delete().eq("id", id)
  if (error) return { error: error.message }

  revalidatePath("/")
  return OK
}

/**
 * Logs one repetition against a day, wrapping back to zero once the target is
 * met — so a single control both advances and clears.
 *
 * `dayInput` defaults to the caller's current Citrin day; passing an earlier
 * one backfills a day that was lived but never logged. The bounds are checked
 * here and not only in the UI, because a server action is a public endpoint.
 *
 * There's no separate daily reset: "done today" is a question about which
 * completion rows exist, so it answers itself the moment the date turns.
 */
export async function advanceHabit(
  id: string,
  tzOffsetInput: number,
  dayInput?: DayKey
): Promise<ActionResult> {
  await requireUser()

  const tzOffset = normalizeTzOffset(tzOffsetInput)
  const today = activeDayKey(new Date(), tzOffset)
  const day = dayInput ?? today
  const earliest = shiftDay(today, -HISTORY_WINDOW_DAYS)

  if (!isDayKey(day)) return { error: "That isn't a real date." }
  if (day > today) return { error: "That day hasn't happened yet." }
  if (day < earliest) {
    return { error: `Only the last ${HISTORY_WINDOW_DAYS} days can be edited.` }
  }

  const supabase = await createClient()

  // RLS turns this into the ownership check: someone else's habit reads back
  // as null rather than as a row we could then write history against.
  const { data: habit, error: habitError } = await supabase
    .from("habits")
    .select("id, target_count")
    .eq("id", id)
    .maybeSingle()

  if (habitError) return { error: habitError.message }
  if (!habit) return { error: "Habit not found." }

  const { data: rows, error: readError } = await supabase
    .from("habit_completions")
    .select("day, completed_count")
    .eq("habit_id", id)
    .gte("day", earliest)

  if (readError) return { error: readError.message }

  const counts: DayCounts = {}
  for (const row of rows ?? []) counts[row.day] = row.completed_count

  const target = Math.max(habit.target_count, 1)
  const next = nextCount(counts[day] ?? 0, target)

  if (next === 0) {
    const { error } = await supabase
      .from("habit_completions")
      .delete()
      .eq("habit_id", id)
      .eq("day", day)

    if (error) return { error: error.message }
    delete counts[day]
  } else {
    const { error } = await supabase
      .from("habit_completions")
      .upsert(
        { habit_id: id, day, completed_count: next },
        { onConflict: "habit_id,day" }
      )

    if (error) return { error: error.message }
    counts[day] = next
  }

  // The mirror columns always describe *today*, whichever day was just edited.

  const { error: mirrorError } = await supabase
    .from("habits")
    .update(mirrorColumns(counts, target, today))
    .eq("id", id)

  if (mirrorError) return { error: mirrorError.message }

  revalidatePath("/")
  return OK
}
