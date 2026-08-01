import type { Habit } from "@/lib/database.types"

export const DAY_MS = 86_400_000

/**
 * `completed_today` and `streak_count` are stored values that go stale the
 * moment the clock rolls past midnight, and the server has no idea which
 * midnight the user means. So the client sends its UTC offset (the value
 * `Date.prototype.getTimezoneOffset()` returns) and both sides derive the
 * truth from `last_completed_at`.
 */
export type HabitView = Habit & {
  /** Completed on the user's *current* local day. */
  doneToday: boolean
  /** Streak, zeroed out once a day has actually been missed. */
  streak: number
}

/** Offsets range from -720 to +840 in the real world; anything else is junk. */
export function normalizeTzOffset(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0
  return Math.trunc(Math.min(Math.max(value, -900), 900))
}

/** The `YYYY-MM-DD` the instant falls on, in the caller's local time. */
export function localDayKey(date: Date, tzOffsetMinutes: number): string {
  const shifted = new Date(date.getTime() - tzOffsetMinutes * 60_000)
  return shifted.toISOString().slice(0, 10)
}

export function deriveHabit(
  habit: Habit,
  tzOffset: number,
  now: Date = new Date()
): HabitView {
  const today = localDayKey(now, tzOffset)
  const yesterday = localDayKey(new Date(now.getTime() - DAY_MS), tzOffset)

  const lastDay = habit.last_completed_at
    ? localDayKey(new Date(habit.last_completed_at), tzOffset)
    : null

  const doneToday = lastDay === today
  const streak = doneToday || lastDay === yesterday ? habit.streak_count : 0

  return { ...habit, doneToday, streak }
}

/** True when the stored columns disagree with reality and need rewriting. */
export function isStale(habit: Habit, view: HabitView): boolean {
  return (
    habit.completed_today !== view.doneToday ||
    habit.streak_count !== view.streak
  )
}

/** The row shape after toggling — pure, so the client can predict it exactly. */
export function nextCompletionState(
  habit: Habit,
  tzOffset: number,
  now: Date = new Date()
): Pick<Habit, "completed_today" | "streak_count" | "last_completed_at"> {
  const { doneToday, streak } = deriveHabit(habit, tzOffset, now)

  if (doneToday) {
    const remaining = Math.max(streak - 1, 0)

    return {
      completed_today: false,
      streak_count: remaining,
      // Undoing today's tick leaves the run intact up to yesterday, so anchor
      // the streak there instead of erasing it.
      last_completed_at:
        remaining > 0 ? new Date(now.getTime() - DAY_MS).toISOString() : null,
    }
  }

  return {
    completed_today: true,
    // `streak` is already 0 unless the run reaches back to yesterday.
    streak_count: streak + 1,
    last_completed_at: now.toISOString(),
  }
}
