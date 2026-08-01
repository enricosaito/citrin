"use client"

import * as React from "react"
import { Flame, Plus, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

/* -------------------------------------------------------------------------- */
/*                                    Types                                   */
/* -------------------------------------------------------------------------- */

type DayKey = string // "YYYY-MM-DD", local time

type Habit = {
  id: string
  name: string
  createdAt: DayKey
  /** Every day the habit was marked complete. */
  completedDates: DayKey[]
}

/* -------------------------------------------------------------------------- */
/*                                   Helpers                                  */
/* -------------------------------------------------------------------------- */

const STORAGE_KEY = "citrin.habits.v1"
const TRAIL_LENGTH = 7

/** Local-time day key. Avoids the UTC off-by-one of `toISOString()`. */
function toDayKey(date: Date): DayKey {
  const month = `${date.getMonth() + 1}`.padStart(2, "0")
  const day = `${date.getDate()}`.padStart(2, "0")
  return `${date.getFullYear()}-${month}-${day}`
}

function addDays(date: Date, amount: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + amount)
  return next
}

/** The last `count` days, oldest first, ending today. */
function recentDays(count: number): DayKey[] {
  const today = new Date()
  return Array.from({ length: count }, (_, i) =>
    toDayKey(addDays(today, i - (count - 1)))
  )
}

/**
 * Consecutive completed days ending today (or yesterday, so a streak isn't
 * reported as broken until the day is actually missed).
 */
function currentStreak(completedDates: DayKey[]): number {
  const done = new Set(completedDates)
  const today = new Date()

  let cursor = done.has(toDayKey(today)) ? today : addDays(today, -1)
  let streak = 0

  while (done.has(toDayKey(cursor))) {
    streak += 1
    cursor = addDays(cursor, -1)
  }

  return streak
}

function isHabitArray(value: unknown): value is Habit[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        typeof item?.id === "string" &&
        typeof item?.name === "string" &&
        Array.isArray(item?.completedDates)
    )
  )
}

/* -------------------------------------------------------------------------- */
/*                                    Store                                   */
/* -------------------------------------------------------------------------- */

/*
 * localStorage is the single source of truth. Subscribing to it with
 * `useSyncExternalStore` keeps SSR safe, avoids sync-on-mount effects, and
 * keeps two open tabs in agreement.
 */

const listeners = new Set<() => void>()
let watchingStorage = false

function emit() {
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  if (!watchingStorage) {
    // Fires in *other* tabs only; local writes notify through `emit()`.
    window.addEventListener("storage", emit)
    watchingStorage = true
  }

  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Returns the raw string so React can compare snapshots by value. */
function readRaw(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

function parseHabits(raw: string | null): Habit[] {
  if (!raw) return []

  try {
    const parsed: unknown = JSON.parse(raw)
    return isHabitArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeHabits(update: (previous: Habit[]) => Habit[]) {
  const next = update(parseHabits(readRaw()))

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Storage blocked or full — nothing to fall back to without a backend.
  }

  emit()
}

const serverSnapshot = () => null
const noopSubscribe = () => () => {}

/* -------------------------------------------------------------------------- */
/*                                    Page                                    */
/* -------------------------------------------------------------------------- */

export default function Page() {
  const raw = React.useSyncExternalStore(subscribe, readRaw, serverSnapshot)
  const habits = React.useMemo(() => parseHabits(raw), [raw])

  // False through SSR and the hydration pass, true from then on.
  const hydrated = React.useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false
  )

  const today = toDayKey(new Date())

  function addHabit(name: string) {
    writeHabits((previous) => [
      ...previous,
      {
        id: crypto.randomUUID(),
        name,
        createdAt: today,
        completedDates: [],
      },
    ])
  }

  function toggleHabit(id: string) {
    writeHabits((previous) =>
      previous.map((habit) => {
        if (habit.id !== id) return habit

        const done = habit.completedDates.includes(today)
        return {
          ...habit,
          completedDates: done
            ? habit.completedDates.filter((date) => date !== today)
            : [...habit.completedDates, today],
        }
      })
    )
  }

  function deleteHabit(id: string) {
    writeHabits((previous) => previous.filter((habit) => habit.id !== id))
  }

  const completedToday = habits.filter((habit) =>
    habit.completedDates.includes(today)
  ).length

  return (
    <main className="min-h-svh bg-background">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-10 px-6 py-16 sm:py-24">
        <Header />

        <div className="flex flex-col gap-4">
          <HabitComposer onAdd={addHabit} />
          <DailyProgress completed={completedToday} total={habits.length} />
        </div>

        <HabitList
          habits={habits}
          today={today}
          hydrated={hydrated}
          onToggle={toggleHabit}
          onDelete={deleteHabit}
        />
      </div>
    </main>
  )
}

/* -------------------------------------------------------------------------- */
/*                                 Components                                 */
/* -------------------------------------------------------------------------- */

function Header() {
  return (
    <header className="flex flex-col gap-2 border-b border-border pb-6">
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden
          className="size-2 rotate-45 bg-primary shadow-[0_0_12px_var(--primary)]"
        />
        <h1 className="font-heading text-2xl leading-none font-medium tracking-tight">
          Citrin
        </h1>
      </div>
      <p className="pl-[1.125rem] font-mono text-[0.7rem] tracking-[0.28em] text-muted-foreground uppercase">
        Become Sharp
      </p>
    </header>
  )
}

function HabitComposer({ onAdd }: { onAdd: (name: string) => void }) {
  const [value, setValue] = React.useState("")

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const name = value.trim()
    if (!name) return

    onAdd(name)
    setValue("")
  }

  return (
    <form onSubmit={handleSubmit} className="flex items-center gap-2">
      <Input
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Define a habit…"
        aria-label="New habit"
        autoComplete="off"
        className="h-10 flex-1 rounded-lg border-border bg-card/60 px-3.5 transition-colors hover:border-foreground/20 dark:bg-card/60"
      />
      <Button
        type="submit"
        disabled={!value.trim()}
        className="h-10 px-4 transition-colors"
      >
        <Plus data-icon="inline-start" />
        Add
      </Button>
    </form>
  )
}

function DailyProgress({
  completed,
  total,
}: {
  completed: number
  total: number
}) {
  const ratio = total === 0 ? 0 : completed / total

  return (
    <div className="flex items-center gap-3">
      <div
        className="h-px flex-1 overflow-hidden bg-border"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={completed}
        aria-label="Habits completed today"
      >
        <div
          className="h-full bg-primary transition-[width] duration-500 ease-out"
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
      <span className="font-mono text-[0.7rem] tracking-widest text-muted-foreground tabular-nums">
        {completed} / {total} TODAY
      </span>
    </div>
  )
}

function HabitList({
  habits,
  today,
  hydrated,
  onToggle,
  onDelete,
}: {
  habits: Habit[]
  today: DayKey
  hydrated: boolean
  onToggle: (id: string) => void
  onDelete: (id: string) => void
}) {
  // Nothing renders until localStorage is read, so the empty state never flashes.
  if (!hydrated) {
    return <Card className="h-24 animate-pulse gap-0 py-0 opacity-40" />
  }

  if (habits.length === 0) {
    return (
      <Card className="gap-0 py-0">
        <p className="px-6 py-14 text-center text-sm text-muted-foreground">
          No habits yet. Start sharpening.
        </p>
      </Card>
    )
  }

  return (
    <Card className="gap-0 divide-y divide-border py-0">
      {habits.map((habit) => (
        <HabitItem
          key={habit.id}
          habit={habit}
          today={today}
          onToggle={onToggle}
          onDelete={onDelete}
        />
      ))}
    </Card>
  )
}

function HabitItem({
  habit,
  today,
  onToggle,
  onDelete,
}: {
  habit: Habit
  today: DayKey
  onToggle: (id: string) => void
  onDelete: (id: string) => void
}) {
  const completedDates = React.useMemo(
    () => new Set(habit.completedDates),
    [habit.completedDates]
  )
  const trail = React.useMemo(() => recentDays(TRAIL_LENGTH), [])

  const done = completedDates.has(today)
  const streak = currentStreak(habit.completedDates)

  return (
    <div className="group/habit flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-foreground/[0.025]">
      <Checkbox
        checked={done}
        onCheckedChange={() => onToggle(habit.id)}
        aria-label={`Mark ${habit.name} complete for today`}
        className="size-[1.125rem] rounded-[5px] transition-colors"
      />

      <span
        className={cn(
          "min-w-0 flex-1 truncate text-sm transition-colors",
          done ? "text-muted-foreground" : "text-foreground"
        )}
      >
        {habit.name}
      </span>

      <div className="hidden items-center gap-1 sm:flex" aria-hidden>
        {trail.map((day) => (
          <span
            key={day}
            className={cn(
              "size-1.5 rounded-full transition-colors",
              completedDates.has(day) ? "bg-primary" : "bg-foreground/15",
              day === today &&
                !completedDates.has(day) &&
                "ring-1 ring-primary/40"
            )}
          />
        ))}
      </div>

      <span
        title={`${habit.completedDates.length} total completions`}
        className={cn(
          "flex w-12 shrink-0 items-center justify-end gap-1 font-mono text-xs tabular-nums transition-colors",
          streak > 0 ? "text-primary" : "text-muted-foreground/50"
        )}
      >
        <Flame className="size-3.5" />
        {streak}
      </span>

      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Delete ${habit.name}`}
        onClick={() => onDelete(habit.id)}
        className="shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover/habit:opacity-100 hover:text-destructive focus-visible:opacity-100 max-sm:opacity-100"
      >
        <Trash2 />
      </Button>
    </div>
  )
}
