"use server"

import { revalidatePath } from "next/cache"

import { requireUser } from "@/lib/auth"
import type { HabitCategory } from "@/lib/database.types"
import {
  HISTORY_WINDOW_DAYS,
  isHabitCategory,
  localDayKey,
  mirrorColumns,
  normalizeTzOffset,
  shiftDay,
} from "@/lib/habits"
import { createClient } from "@/lib/supabaseServer"

export type ActionResult = { error: string | null }

const OK: ActionResult = { error: null }
const MAX_NAME_LENGTH = 120

/*
 * RLS is what actually enforces ownership — every query below is scoped to
 * auth.uid() by the database. `requireUser()` is here so a signed-out call
 * fails fast and loudly instead of silently touching zero rows.
 */

export async function createHabit(
  name: string,
  category: HabitCategory
): Promise<ActionResult> {
  await requireUser()

  const trimmed = name.trim()
  if (!trimmed) return { error: "Name the habit first." }
  if (trimmed.length > MAX_NAME_LENGTH) {
    return { error: `Keep it under ${MAX_NAME_LENGTH} characters.` }
  }
  if (!isHabitCategory(category)) return { error: "Pick a category." }

  const supabase = await createClient()
  // user_id is filled in by the column's auth.uid() default.
  const { error } = await supabase
    .from("habits")
    .insert({ name: trimmed, category })
  if (error) return { error: error.message }

  revalidatePath("/")
  return OK
}

/**
 * Ticks — or un-ticks — the habit for the caller's *local* day, then rewrites
 * the mirror columns from the resulting history. There's no separate daily
 * reset: "done today" is a question about the completion rows, so it answers
 * itself the moment the date changes.
 */
export async function toggleHabit(
  id: string,
  tzOffsetInput: number
): Promise<ActionResult> {
  await requireUser()

  const tzOffset = normalizeTzOffset(tzOffsetInput)
  const today = localDayKey(new Date(), tzOffset)
  const supabase = await createClient()

  // RLS turns this into the ownership check: someone else's habit reads back
  // as null rather than as a row we could then write history against.
  const { data: habit, error: habitError } = await supabase
    .from("habits")
    .select("id")
    .eq("id", id)
    .maybeSingle()

  if (habitError) return { error: habitError.message }
  if (!habit) return { error: "Habit not found." }

  const { data: rows, error: readError } = await supabase
    .from("habit_completions")
    .select("day")
    .eq("habit_id", id)
    .gte("day", shiftDay(today, -HISTORY_WINDOW_DAYS))

  if (readError) return { error: readError.message }

  const days = new Set((rows ?? []).map((row) => row.day))

  if (days.has(today)) {
    const { error } = await supabase
      .from("habit_completions")
      .delete()
      .eq("habit_id", id)
      .eq("day", today)

    if (error) return { error: error.message }
    days.delete(today)
  } else {
    const { error } = await supabase
      .from("habit_completions")
      .insert({ habit_id: id, day: today })

    if (error) return { error: error.message }
    days.add(today)
  }

  const { error: mirrorError } = await supabase
    .from("habits")
    .update(mirrorColumns(days, today))
    .eq("id", id)

  if (mirrorError) return { error: mirrorError.message }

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
