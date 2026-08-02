import type { Habit, HabitCategory } from "@/lib/database.types"

export const DAY_MS = 86_400_000

/**
 * How far back the app reads completion history. Wide enough to cover the
 * month grid plus a long streak, narrow enough to stay a single cheap query.
 */
export const HISTORY_WINDOW_DAYS = 200

/* -------------------------------------------------------------------------- */
/*                                 Categories                                 */
/* -------------------------------------------------------------------------- */

/** Order is the display order. Mirrors the `habit_category` Postgres enum. */
export const HABIT_CATEGORIES = ["mind", "body", "craft", "spirit"] as const

export const CATEGORY_META: Record<
  HabitCategory,
  { label: string; blurb: string; color: string }
> = {
  mind: {
    label: "Mind",
    blurb: "Study, read, think",
    color: "var(--cat-mind)",
  },
  body: {
    label: "Body",
    blurb: "Train, sleep, fuel",
    color: "var(--cat-body)",
  },
  craft: {
    label: "Craft",
    blurb: "Build, ship, practise",
    color: "var(--cat-craft)",
  },
  spirit: {
    label: "Spirit",
    blurb: "Reflect, still, connect",
    color: "var(--cat-spirit)",
  },
}

export const DEFAULT_CATEGORY: HabitCategory = "craft"

export function isHabitCategory(value: unknown): value is HabitCategory {
  return HABIT_CATEGORIES.includes(value as HabitCategory)
}

/** Never throws: a row from an older schema still renders, just as Craft. */
export function habitCategory(value: unknown): HabitCategory {
  return isHabitCategory(value) ? value : DEFAULT_CATEGORY
}

export function categoryMeta(value: unknown) {
  return CATEGORY_META[habitCategory(value)]
}

/* -------------------------------------------------------------------------- */
/*                                 Day keys                                   */
/* -------------------------------------------------------------------------- */

/**
 * Every date in this module is a `YYYY-MM-DD` string in the *user's* local
 * timezone. Keeping them as strings dodges the whole class of bugs where a
 * `Date` silently re-interprets itself in another zone.
 */
export type DayKey = string

/** Offsets range from -720 to +840 in the real world; anything else is junk. */
export function normalizeTzOffset(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0
  return Math.trunc(Math.min(Math.max(value, -900), 900))
}

/** The day the instant falls on, in the caller's local time. */
export function localDayKey(date: Date, tzOffsetMinutes: number): DayKey {
  const shifted = new Date(date.getTime() - tzOffsetMinutes * 60_000)
  return shifted.toISOString().slice(0, 10)
}

/**
 * Day-key arithmetic runs on UTC midnights, where a day is exactly 86400s —
 * no DST discontinuity to fall into.
 */
function toUtcMidnight(day: DayKey): Date {
  return new Date(`${day}T00:00:00.000Z`)
}

export function shiftDay(day: DayKey, delta: number): DayKey {
  return new Date(toUtcMidnight(day).getTime() + delta * DAY_MS)
    .toISOString()
    .slice(0, 10)
}

/** Every day in the month containing `day`, in order. */
export function monthDays(day: DayKey): DayKey[] {
  const [year, month] = day.split("-").map(Number)
  // Day 0 of the *next* month is the last day of this one.
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const prefix = day.slice(0, 7)

  return Array.from(
    { length },
    (_, index) => `${prefix}-${String(index + 1).padStart(2, "0")}`
  )
}

/* -------------------------------------------------------------------------- */
/*                                 Formatting                                 */
/* -------------------------------------------------------------------------- */

// Spelled out rather than delegated to `Intl`, so the server and the browser
// can never disagree about the string and trip a hydration mismatch.
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
]

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
]

export function weekdayIndex(day: DayKey): number {
  return toUtcMidnight(day).getUTCDay()
}

export function weekdayName(day: DayKey): string {
  return WEEKDAYS[weekdayIndex(day)]
}

/** `August 2026` */
export function formatMonth(day: DayKey): string {
  const [year, month] = day.split("-").map(Number)
  return `${MONTHS[month - 1]} ${year}`
}

/** `August 2, 2026` */
export function formatLongDate(day: DayKey): string {
  const [year, month, date] = day.split("-").map(Number)
  return `${MONTHS[month - 1]} ${date}, ${year}`
}

/** `Sat, Aug 2` — for the grid tooltips. */
export function formatShortDate(day: DayKey): string {
  const [, month, date] = day.split("-").map(Number)
  return `${WEEKDAYS[weekdayIndex(day)].slice(0, 3)}, ${MONTHS[month - 1].slice(0, 3)} ${date}`
}

/* -------------------------------------------------------------------------- */
/*                              Derived habit view                            */
/* -------------------------------------------------------------------------- */

export type HabitView = Habit & {
  /** Completed on the user's *current* local day. */
  doneToday: boolean
  /** Consecutive days ending today (or yesterday, if today is still open). */
  streak: number
  /** Every day of the current month, in order. */
  cells: MonthCell[]
  /** Days ticked this month. */
  monthDone: number
  /** Days this month the habit has existed and is not in the future. */
  monthTracked: number
}

export type MonthCell = {
  day: DayKey
  done: boolean
  isToday: boolean
  /** Beyond today, or before the habit existed — never a miss. */
  inactive: boolean
}

/**
 * A streak is only alive if it reaches back to today or yesterday; an untouched
 * day in between breaks it. Walking the set beats trusting a stored counter,
 * which goes wrong the moment a midnight passes with nobody watching.
 */
export function computeStreak(
  days: ReadonlySet<DayKey>,
  today: DayKey
): number {
  let cursor = days.has(today) ? today : shiftDay(today, -1)

  let streak = 0
  while (days.has(cursor)) {
    streak += 1
    cursor = shiftDay(cursor, -1)
  }

  return streak
}

export function buildMonth(
  days: ReadonlySet<DayKey>,
  today: DayKey,
  createdDay: DayKey
): MonthCell[] {
  return monthDays(today).map((day) => ({
    day,
    done: days.has(day),
    isToday: day === today,
    inactive: day > today || day < createdDay,
  }))
}

export function deriveHabit(
  habit: Habit,
  completions: readonly DayKey[],
  today: DayKey,
  tzOffset: number
): HabitView {
  const days = new Set(completions)
  const createdDay = localDayKey(new Date(habit.created_at), tzOffset)
  const cells = buildMonth(days, today, createdDay)

  return {
    ...habit,
    doneToday: days.has(today),
    streak: computeStreak(days, today),
    cells,
    monthDone: cells.filter((cell) => cell.done).length,
    monthTracked: cells.filter((cell) => !cell.inactive).length,
  }
}

/**
 * The mirror columns on `habits`, recomputed from history. They exist so the
 * very first server render — which has no idea what timezone the visitor is
 * in — still has something honest to paint.
 */
export function mirrorColumns(
  days: ReadonlySet<DayKey>,
  today: DayKey
): Pick<Habit, "completed_today" | "streak_count" | "last_completed_at"> {
  const latest = [...days].sort().at(-1) ?? null

  return {
    completed_today: days.has(today),
    streak_count: computeStreak(days, today),
    last_completed_at: latest ? `${latest}T12:00:00.000Z` : null,
  }
}
