"use server"

import { revalidatePath } from "next/cache"

import { requireUser } from "@/lib/auth"
import {
  deriveHabit,
  isStale,
  nextCompletionState,
  normalizeTzOffset,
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

export async function createHabit(name: string): Promise<ActionResult> {
  await requireUser()

  const trimmed = name.trim()
  if (!trimmed) return { error: "Name the habit first." }
  if (trimmed.length > MAX_NAME_LENGTH) {
    return { error: `Keep it under ${MAX_NAME_LENGTH} characters.` }
  }

  const supabase = await createClient()
  // user_id is filled in by the column's auth.uid() default.
  const { error } = await supabase.from("habits").insert({ name: trimmed })
  if (error) return { error: error.message }

  revalidatePath("/")
  return OK
}

export async function toggleHabit(
  id: string,
  tzOffsetInput: number
): Promise<ActionResult> {
  await requireUser()

  const tzOffset = normalizeTzOffset(tzOffsetInput)
  const supabase = await createClient()

  // Read-then-write: the new streak depends on when this habit was last done.
  const { data: habit, error: readError } = await supabase
    .from("habits")
    .select("*")
    .eq("id", id)
    .single()

  if (readError) return { error: readError.message }
  if (!habit) return { error: "Habit not found." }

  const { error } = await supabase
    .from("habits")
    .update(nextCompletionState(habit, tzOffset))
    .eq("id", id)

  if (error) return { error: error.message }

  revalidatePath("/")
  return OK
}

export async function deleteHabit(id: string): Promise<ActionResult> {
  await requireUser()

  const supabase = await createClient()
  const { error } = await supabase.from("habits").delete().eq("id", id)
  if (error) return { error: error.message }

  revalidatePath("/")
  return OK
}

/**
 * The naive daily reset: whenever the app loads, rewrite any row whose
 * `completed_today` / `streak_count` drifted out of date because a midnight
 * passed. No cron, and it self-heals in whatever timezone the user is in.
 */
export async function syncStaleHabits(
  tzOffsetInput: number
): Promise<ActionResult> {
  await requireUser()

  const tzOffset = normalizeTzOffset(tzOffsetInput)
  const supabase = await createClient()

  const { data: habits, error } = await supabase.from("habits").select("*")
  if (error) return { error: error.message }

  const now = new Date()
  const stale = (habits ?? [])
    .map((habit) => ({ habit, view: deriveHabit(habit, tzOffset, now) }))
    .filter(({ habit, view }) => isStale(habit, view))

  if (stale.length === 0) return OK

  const results = await Promise.all(
    stale.map(({ habit, view }) =>
      supabase
        .from("habits")
        .update({
          completed_today: view.doneToday,
          streak_count: view.streak,
        })
        .eq("id", habit.id)
    )
  )

  const failure = results.find((result) => result.error)
  if (failure?.error) return { error: failure.error.message }

  revalidatePath("/")
  return OK
}
