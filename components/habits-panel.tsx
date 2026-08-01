"use client"

import * as React from "react"
import { Flame, Plus, Trash2 } from "lucide-react"

import {
  createHabit,
  deleteHabit,
  syncStaleHabits,
  toggleHabit,
  type ActionResult,
} from "@/lib/actions/habits"
import type { Habit } from "@/lib/database.types"
import {
  deriveHabit,
  isStale,
  nextCompletionState,
  type HabitView,
} from "@/lib/habits"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

/* -------------------------------------------------------------------------- */
/*                              Optimistic state                              */
/* -------------------------------------------------------------------------- */

type OptimisticAction =
  | { type: "create"; habit: Habit }
  | { type: "toggle"; id: string; tzOffset: number }
  | { type: "delete"; id: string }

function applyAction(habits: Habit[], action: OptimisticAction): Habit[] {
  switch (action.type) {
    case "create":
      return [...habits, action.habit]
    case "toggle":
      return habits.map((habit) =>
        habit.id === action.id
          ? { ...habit, ...nextCompletionState(habit, action.tzOffset) }
          : habit
      )
    case "delete":
      return habits.filter((habit) => habit.id !== action.id)
  }
}

const noopSubscribe = () => () => {}

/* -------------------------------------------------------------------------- */
/*                                    Panel                                   */
/* -------------------------------------------------------------------------- */

export function HabitsPanel({
  habits,
  loadError,
}: {
  habits: Habit[]
  loadError: string | null
}) {
  const [optimisticHabits, applyOptimistic] = React.useOptimistic(
    habits,
    applyAction
  )
  const [, startTransition] = React.useTransition()
  const [actionError, setActionError] = React.useState<string | null>(null)

  // False through SSR and hydration, true after — so the timezone-derived
  // view can't disagree with what the server rendered.
  const hydrated = React.useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false
  )
  const tzOffset = hydrated ? new Date().getTimezoneOffset() : 0

  const views: HabitView[] = optimisticHabits.map((habit) =>
    hydrated
      ? deriveHabit(habit, tzOffset)
      : {
          ...habit,
          doneToday: habit.completed_today,
          streak: habit.streak_count,
        }
  )

  // Naive daily reset: if a midnight passed since these rows were written,
  // push the corrected values back. Once per mount — a failed sync leaves the
  // rows stale, and retrying on every revalidation would spin forever.
  const syncAttempted = React.useRef(false)

  React.useEffect(() => {
    if (!hydrated || syncAttempted.current) return

    const drifted = habits.some((habit) =>
      isStale(habit, deriveHabit(habit, tzOffset))
    )
    if (!drifted) return

    syncAttempted.current = true
    void syncStaleHabits(tzOffset)
  }, [habits, hydrated, tzOffset])

  function run(
    optimistic: OptimisticAction,
    action: () => Promise<ActionResult>
  ) {
    startTransition(async () => {
      applyOptimistic(optimistic)
      const result = await action()
      setActionError(result.error)
    })
  }

  function onCreate(name: string) {
    run(
      {
        type: "create",
        habit: {
          id: `optimistic:${crypto.randomUUID()}`,
          user_id: "",
          name,
          created_at: new Date().toISOString(),
          completed_today: false,
          streak_count: 0,
          last_completed_at: null,
        },
      },
      () => createHabit(name)
    )
  }

  function onToggle(id: string) {
    run({ type: "toggle", id, tzOffset }, () => toggleHabit(id, tzOffset))
  }

  function onDelete(id: string) {
    run({ type: "delete", id }, () => deleteHabit(id))
  }

  const completedToday = views.filter((view) => view.doneToday).length
  const error = loadError ?? actionError

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-4">
        <HabitComposer onCreate={onCreate} />
        <DailyProgress completed={completedToday} total={views.length} />
        {error ? (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        ) : null}
      </div>

      {views.length === 0 ? (
        <Card className="gap-0 py-0">
          <p className="px-6 py-14 text-center text-sm text-muted-foreground">
            No habits yet. Start sharpening.
          </p>
        </Card>
      ) : (
        <Card className="gap-0 divide-y divide-border py-0">
          {views.map((view) => (
            <HabitItem
              key={view.id}
              habit={view}
              onToggle={onToggle}
              onDelete={onDelete}
            />
          ))}
        </Card>
      )}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*                                 Components                                 */
/* -------------------------------------------------------------------------- */

function HabitComposer({ onCreate }: { onCreate: (name: string) => void }) {
  const [value, setValue] = React.useState("")

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const name = value.trim()
    if (!name) return

    onCreate(name)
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
        maxLength={120}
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

function HabitItem({
  habit,
  onToggle,
  onDelete,
}: {
  habit: HabitView
  onToggle: (id: string) => void
  onDelete: (id: string) => void
}) {
  // Rows still being created upstream have no real id to act on yet.
  const pending = habit.id.startsWith("optimistic:")

  return (
    <div
      className={cn(
        "group/habit flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-foreground/[0.025]",
        pending && "opacity-60"
      )}
    >
      <Checkbox
        checked={habit.doneToday}
        disabled={pending}
        onCheckedChange={() => onToggle(habit.id)}
        aria-label={`Mark ${habit.name} complete for today`}
        className="size-[1.125rem] rounded-[5px] transition-colors"
      />

      <span
        className={cn(
          "min-w-0 flex-1 truncate text-sm transition-colors",
          habit.doneToday ? "text-muted-foreground" : "text-foreground"
        )}
      >
        {habit.name}
      </span>

      <span
        title={`${habit.streak}-day streak`}
        className={cn(
          "flex w-12 shrink-0 items-center justify-end gap-1 font-mono text-xs tabular-nums transition-colors",
          habit.streak > 0 ? "text-primary" : "text-muted-foreground/50"
        )}
      >
        <Flame className="size-3.5" />
        {habit.streak}
      </span>

      <Button
        variant="ghost"
        size="icon-sm"
        disabled={pending}
        aria-label={`Delete ${habit.name}`}
        onClick={() => onDelete(habit.id)}
        className="shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover/habit:opacity-100 hover:text-destructive focus-visible:opacity-100 max-sm:opacity-100"
      >
        <Trash2 />
      </Button>
    </div>
  )
}
