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

/** Repetitions logged per day, for one habit. Absent day means zero. */
export type DayCounts = Record<DayKey, number>

/** Every habit's history, keyed by habit id. */
export type CompletionMap = Record<string, DayCounts>

/**
 * A Citrin day doesn't end at midnight — it ends at 04:00 local. Work finished
 * at 1am belongs to the night it came out of, not to the morning that happens
 * to be on the clock.
 */
export const DAY_START_HOUR = 4
const DAY_START_MS = DAY_START_HOUR * 3_600_000

/** Offsets range from -720 to +840 in the real world; anything else is junk. */
export function normalizeTzOffset(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0
  return Math.trunc(Math.min(Math.max(value, -900), 900))
}

/** The calendar day the instant falls on, in the caller's local time. */
export function localDayKey(date: Date, tzOffsetMinutes: number): DayKey {
  const shifted = new Date(date.getTime() - tzOffsetMinutes * 60_000)
  return shifted.toISOString().slice(0, 10)
}

/**
 * The Citrin day the instant belongs to. Between midnight and 04:00 this is
 * still yesterday — winding the clock back four hours before asking for the
 * calendar day is all the rule amounts to.
 */
export function activeDayKey(date: Date, tzOffsetMinutes: number): DayKey {
  return localDayKey(new Date(date.getTime() - DAY_START_MS), tzOffsetMinutes)
}

/** Rejects malformed strings *and* impossible dates like `2026-02-31`. */
export function isDayKey(value: unknown): value is DayKey {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }

  const parsed = new Date(`${value}T00:00:00.000Z`)
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  )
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

/** The first of the month `delta` months away. Anchors month navigation. */
export function shiftMonth(day: DayKey, delta: number): DayKey {
  const [year, month] = day.split("-").map(Number)
  return new Date(Date.UTC(year, month - 1 + delta, 1))
    .toISOString()
    .slice(0, 10)
}

/** `2026-08` — the month two day keys have to share to be the same month. */
export function monthKey(day: DayKey): string {
  return day.slice(0, 7)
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
/*                              Drafts and limits                             */
/* -------------------------------------------------------------------------- */

export const MAX_NAME_LENGTH = 120
export const MAX_REASON_LENGTH = 280
export const MAX_TARGET_COUNT = 50

/** What the create/edit form produces. Mirrors the column constraints. */
export type HabitDraft = {
  name: string
  category: HabitCategory
  targetCount: number
  isKeystone: boolean
  /** Empty string means "no reason", which the row stores as NULL. */
  reason: string
}

export const EMPTY_DRAFT: HabitDraft = {
  name: "",
  category: DEFAULT_CATEGORY,
  targetCount: 1,
  isKeystone: false,
  reason: "",
}

export function draftFromHabit(habit: Habit): HabitDraft {
  return {
    name: habit.name,
    category: habitCategory(habit.category),
    targetCount: habit.target_count,
    isKeystone: habit.is_keystone,
    reason: habit.reason ?? "",
  }
}

export function normalizeDraft(draft: HabitDraft): HabitDraft {
  return {
    name: draft.name.trim(),
    category: habitCategory(draft.category),
    targetCount: Math.trunc(
      Math.min(Math.max(draft.targetCount || 1, 1), MAX_TARGET_COUNT)
    ),
    isKeystone: Boolean(draft.isKeystone),
    reason: draft.reason.trim(),
  }
}

/**
 * The single source of validation truth, so the form and the server action
 * can't drift apart. Returns a message, or null when the draft is sound.
 */
export function validateDraft(draft: HabitDraft): string | null {
  const { name, reason, isKeystone, targetCount } = normalizeDraft(draft)

  if (!name) return "Name the habit first."
  if (name.length > MAX_NAME_LENGTH) {
    return `Keep the name under ${MAX_NAME_LENGTH} characters.`
  }
  if (reason.length > MAX_REASON_LENGTH) {
    return `Keep the reason under ${MAX_REASON_LENGTH} characters.`
  }
  if (isKeystone && !reason) {
    return "A keystone habit needs a reason. Why does this one matter?"
  }
  if (targetCount < 1 || targetCount > MAX_TARGET_COUNT) {
    return `Target must be between 1 and ${MAX_TARGET_COUNT} a day.`
  }

  return null
}

/* -------------------------------------------------------------------------- */
/*                              Derived habit view                            */
/* -------------------------------------------------------------------------- */

export type HabitView = Habit & {
  /** The whole logged history, so past days stay editable. */
  counts: DayCounts
  /** The local day this habit came into existence, under the 04:00 rule. */
  createdDay: DayKey
  /** Repetitions logged on the user's *current* local day. */
  count: number
  /** Repetitions that count as done. */
  target: number
  /** `count / target`, clamped to 1. */
  ratio: number
  /** Target met today. */
  doneToday: boolean
  /** Consecutive days ending today (or yesterday, if today is still open). */
  streak: number
  /** Points this habit is worth when its target is met. */
  weight: number
  /** Every day of the current month, in order. */
  cells: MonthCell[]
  /** Days this month that met the target. */
  monthDone: number
  /** Days this month the habit has existed and is not in the future. */
  monthTracked: number
}

export type MonthCell = {
  day: DayKey
  count: number
  /** Target met. */
  done: boolean
  /** Some reps logged, but short of the target. */
  partial: boolean
  isToday: boolean
  /** Beyond today, or before the habit existed — never a miss. */
  inactive: boolean
}

/** The days whose logged reps reached the target. */
export function completedDays(counts: DayCounts, target: number): Set<DayKey> {
  const days = new Set<DayKey>()

  for (const [day, count] of Object.entries(counts)) {
    if (count >= target) days.add(day)
  }

  return days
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

/**
 * `anchor` picks the month; `today` and `createdDay` decide which of its days
 * are real. Separating the two is what lets the history dialog page backwards
 * through months the card itself never shows.
 */
export function buildMonth(
  counts: DayCounts,
  target: number,
  anchor: DayKey,
  today: DayKey,
  createdDay: DayKey
): MonthCell[] {
  return monthDays(anchor).map((day) => {
    const count = counts[day] ?? 0

    return {
      day,
      count,
      done: count >= target,
      partial: count > 0 && count < target,
      isToday: day === today,
      inactive: day > today || day < createdDay,
    }
  })
}

export function deriveHabit(
  habit: Habit,
  counts: DayCounts,
  today: DayKey,
  tzOffset: number
): HabitView {
  const target = Math.max(habit.target_count, 1)
  const count = counts[today] ?? 0
  const createdDay = activeDayKey(new Date(habit.created_at), tzOffset)
  const cells = buildMonth(counts, target, today, today, createdDay)

  return {
    ...habit,
    counts,
    createdDay,
    count,
    target,
    ratio: Math.min(count / target, 1),
    doneToday: count >= target,
    streak: computeStreak(completedDays(counts, target), today),
    weight: habitWeight(habit),
    cells,
    monthDone: cells.filter((cell) => cell.done).length,
    monthTracked: cells.filter((cell) => !cell.inactive).length,
  }
}

/** One tap forward. Reaching the target and tapping again clears the day. */
export function nextCount(current: number, target: number): number {
  return current >= target ? 0 : current + 1
}

/**
 * The mirror columns on `habits`, recomputed from history. They exist so the
 * very first server render — which has no idea what timezone the visitor is
 * in — still has something honest to paint.
 */
export function mirrorColumns(
  counts: DayCounts,
  target: number,
  today: DayKey
): Pick<Habit, "completed_today" | "streak_count" | "last_completed_at"> {
  const days = completedDays(counts, target)
  const latest = [...days].sort().at(-1) ?? null

  return {
    completed_today: days.has(today),
    streak_count: computeStreak(days, today),
    last_completed_at: latest ? `${latest}T12:00:00.000Z` : null,
  }
}

/* -------------------------------------------------------------------------- */
/*                                Citrin Score                                */
/* -------------------------------------------------------------------------- */

/**
 * A keystone is the one habit in its category that moves everything else, so
 * it carries three times the weight. The ratio matters more than the numbers:
 * clearing all four keystones and nothing else already puts the day past 50 on
 * a typical roster, which is the behaviour we want to reward.
 */
export const KEYSTONE_WEIGHT = 3
export const NORMAL_WEIGHT = 1

export function habitWeight(habit: Pick<Habit, "is_keystone">): number {
  return habit.is_keystone ? KEYSTONE_WEIGHT : NORMAL_WEIGHT
}

export type ScoreBreakdown = {
  /** 0–100, rounded. */
  score: number
  earnedPoints: number
  possiblePoints: number
  /** Habits whose target was met. */
  completed: number
  total: number
}

/**
 * Multi-rep habits earn proportionally: two of three reps on a keystone is
 * worth 2 of its 3 points. Partial credit reduces to the plain binary case
 * whenever the target is 1, and it beats all-or-nothing at reflecting a day
 * that was most of the way there.
 */
export function computeScore(views: readonly HabitView[]): ScoreBreakdown {
  let earnedPoints = 0
  let possiblePoints = 0
  let completed = 0

  for (const view of views) {
    possiblePoints += view.weight
    earnedPoints += view.weight * view.ratio
    if (view.doneToday) completed += 1
  }

  const score =
    possiblePoints === 0
      ? 0
      : Math.min(
          Math.max(Math.round((earnedPoints / possiblePoints) * 100), 0),
          100
        )

  return {
    score,
    earnedPoints: Math.round(earnedPoints * 10) / 10,
    possiblePoints,
    completed,
    total: views.length,
  }
}
