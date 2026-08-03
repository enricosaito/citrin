import type { Habit } from "@/lib/database.types"
import {
  buildMonth,
  completedDays,
  computeScore,
  computeStreak,
  deriveHabit,
  KEYSTONE_WEIGHT,
  mirrorColumns,
  monthDays,
  nextCount,
  normalizeDraft,
  shiftDay,
  validateDraft,
  type DayCounts,
  type HabitDraft,
} from "@/lib/habits"

let failures = 0
function eq(label: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual)
  const e = JSON.stringify(expected)
  if (a !== e) {
    failures += 1
    console.log(`FAIL ${label}\n  actual   ${a}\n  expected ${e}`)
  } else {
    console.log(`ok   ${label} = ${a}`)
  }
}

const TODAY = "2026-08-02"

function habit(over: Partial<Habit> = {}): Habit {
  return {
    id: "h1",
    user_id: "u1",
    name: "Habit",
    category: "craft",
    is_keystone: false,
    reason: null,
    target_count: 1,
    created_at: "2026-01-01T00:00:00.000Z",
    completed_today: false,
    streak_count: 0,
    last_completed_at: null,
    ...over,
  }
}

function view(over: Partial<Habit>, counts: DayCounts = {}) {
  return deriveHabit(habit(over), counts, TODAY, 0)
}

/* ---------------------------- day maths (regression) ---------------------- */
eq("shift across month", shiftDay("2026-08-31", 1), "2026-09-01")
eq("shift across year", shiftDay("2026-01-01", -1), "2025-12-31")
eq("leap february", monthDays("2028-02-10").length, 29)
eq("august length", monthDays(TODAY).length, 31)

/* ------------------------------- rep counting ----------------------------- */
eq("advance from zero", nextCount(0, 3), 1)
eq("advance mid-way", nextCount(1, 3), 2)
eq("advance to target", nextCount(2, 3), 3)
eq("advance past target clears", nextCount(3, 3), 0)
eq("single-target toggles on", nextCount(0, 1), 1)
eq("single-target toggles off", nextCount(1, 1), 0)

/* ----------------------- targets change what 'done' means ----------------- */
eq(
  "two of three is not done",
  completedDays({ "2026-08-02": 2 }, 3).has(TODAY),
  false
)
eq(
  "three of three is done",
  completedDays({ "2026-08-02": 3 }, 3).has(TODAY),
  true
)
eq(
  "over-target still done",
  completedDays({ "2026-08-02": 5 }, 3).has(TODAY),
  true
)

const short = view({ target_count: 3 }, { "2026-08-02": 2 })
eq("partial day is not doneToday", short.doneToday, false)
eq("partial ratio", short.ratio, 2 / 3)
eq("partial breaks the streak", short.streak, 0)

const met = view({ target_count: 3 }, { "2026-08-01": 3, "2026-08-02": 3 })
eq("met target counts toward streak", met.streak, 2)

eq(
  "a short day breaks a run",
  computeStreak(
    completedDays({ "2026-07-31": 3, "2026-08-01": 1, "2026-08-02": 3 }, 3),
    TODAY
  ),
  1
)

/* -------------------------------- month grid ------------------------------ */
const cells = buildMonth(
  { "2026-08-01": 3, "2026-08-02": 1 },
  3,
  TODAY,
  "2026-07-15"
)
eq("grid length", cells.length, 31)
eq(
  "full day is done, not partial",
  [cells[0].done, cells[0].partial],
  [true, false]
)
eq(
  "short day is partial, not done",
  [cells[1].done, cells[1].partial],
  [false, true]
)
eq("future day is inactive", cells[2].inactive, true)
eq(
  "days before creation are not misses",
  buildMonth({}, 1, TODAY, TODAY)[0].inactive,
  true
)

/* -------------------------------- the score ------------------------------- */
eq("no habits scores nothing", computeScore([]), {
  score: 0,
  earnedPoints: 0,
  possiblePoints: 0,
  completed: 0,
  total: 0,
})

eq(
  "one normal habit, done",
  computeScore([view({}, { "2026-08-02": 1 })]).score,
  100
)
eq("one normal habit, not done", computeScore([view({})]).score, 0)

// A keystone is worth 3, a normal habit 1: 3 of 4 possible points.
const keystoneDone = computeScore([
  view({ id: "a", is_keystone: true, reason: "why" }, { "2026-08-02": 1 }),
  view({ id: "b" }),
])
eq("keystone outweighs the normal habit", keystoneDone, {
  score: 75,
  earnedPoints: 3,
  possiblePoints: 4,
  completed: 1,
  total: 2,
})

const normalDone = computeScore([
  view({ id: "a", is_keystone: true, reason: "why" }),
  view({ id: "b" }, { "2026-08-02": 1 }),
])
eq("the same day inverted scores far lower", normalDone.score, 25)

// Four keystones cleared and nothing else should still read as a strong day.
const fourKeystones = computeScore([
  ...["mind", "body", "craft", "spirit"].map((category, index) =>
    view(
      {
        id: `k${index}`,
        is_keystone: true,
        reason: "why",
        category: category as Habit["category"],
      },
      { "2026-08-02": 1 }
    )
  ),
  ...Array.from({ length: 6 }, (_, index) => view({ id: `n${index}` })),
])
eq(
  "four keystones alone carry two-thirds of a ten-habit day",
  fourKeystones.score,
  67
)

// Partial credit on a multi-rep keystone: 2 of 3 reps earns 2 of 3 points.
eq(
  "multi-rep keystone earns proportionally",
  computeScore([
    view(
      { is_keystone: true, reason: "why", target_count: 3 },
      { "2026-08-02": 2 }
    ),
  ]),
  {
    score: 67,
    earnedPoints: 2,
    possiblePoints: KEYSTONE_WEIGHT,
    completed: 0,
    total: 1,
  }
)

eq(
  "over-logging cannot push past 100",
  computeScore([view({ target_count: 2 }, { "2026-08-02": 9 })]).score,
  100
)

/* ------------------------------- mirror columns --------------------------- */
eq("mirror respects the target", mirrorColumns({ "2026-08-02": 2 }, 3, TODAY), {
  completed_today: false,
  streak_count: 0,
  last_completed_at: null,
})
eq(
  "mirror marks a met target",
  mirrorColumns({ "2026-08-01": 3, "2026-08-02": 3 }, 3, TODAY),
  {
    completed_today: true,
    streak_count: 2,
    last_completed_at: "2026-08-02T12:00:00.000Z",
  }
)

/* -------------------------------- validation ------------------------------ */
const draft = (over: Partial<HabitDraft> = {}): HabitDraft => ({
  name: "Lift",
  category: "body",
  targetCount: 1,
  isKeystone: false,
  reason: "",
  ...over,
})

eq("a plain habit needs no reason", validateDraft(draft()), null)
eq(
  "a keystone without a reason is rejected",
  validateDraft(draft({ isKeystone: true })),
  "A keystone habit needs a reason. Why does this one matter?"
)
eq(
  "whitespace is not a reason",
  validateDraft(draft({ isKeystone: true, reason: "   " })),
  "A keystone habit needs a reason. Why does this one matter?"
)
eq(
  "a keystone with a reason passes",
  validateDraft(draft({ isKeystone: true, reason: "Stay strong at 40" })),
  null
)
eq(
  "an unnamed habit is rejected",
  validateDraft(draft({ name: "  " })),
  "Name the habit first."
)
eq(
  "an over-long name is rejected",
  validateDraft(draft({ name: "x".repeat(121) })),
  "Keep the name under 120 characters."
)
eq(
  "an over-long reason is rejected",
  validateDraft(draft({ reason: "x".repeat(281) })),
  "Keep the reason under 280 characters."
)

eq(
  "normalize trims",
  normalizeDraft(draft({ name: "  Lift  ", reason: " why " })),
  {
    name: "Lift",
    category: "body",
    targetCount: 1,
    isKeystone: false,
    reason: "why",
  }
)
eq(
  "normalize clamps a huge target",
  normalizeDraft(draft({ targetCount: 999 })).targetCount,
  50
)
eq(
  "normalize floors a zero target",
  normalizeDraft(draft({ targetCount: 0 })).targetCount,
  1
)
eq(
  "normalize rejects an unknown category",
  normalizeDraft(draft({ category: "nonsense" as HabitDraft["category"] }))
    .category,
  "craft"
)

console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`)
process.exit(failures === 0 ? 0 : 1)
