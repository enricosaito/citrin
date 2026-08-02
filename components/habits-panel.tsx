"use client"

import * as React from "react"
import { Flame, Plus, Trash2 } from "lucide-react"

import {
  createHabit,
  deleteHabit,
  toggleHabit,
  type ActionResult,
} from "@/lib/actions/habits"
import type { Habit, HabitCategory } from "@/lib/database.types"
import {
  CATEGORY_META,
  categoryMeta,
  DEFAULT_CATEGORY,
  deriveHabit,
  habitCategory,
  HABIT_CATEGORIES,
  type DayKey,
  type HabitView,
} from "@/lib/habits"
import { MonthGraph } from "@/components/month-graph"
import { useLocalToday } from "@/components/use-local-today"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

/** Completion days keyed by habit id. */
export type CompletionMap = Record<string, DayKey[]>

/** A colour tint that stays legible in both themes. */
function tint(color: string, percent: number) {
  return `color-mix(in oklab, ${color} ${percent}%, transparent)`
}

/* -------------------------------------------------------------------------- */
/*                              Optimistic state                              */
/* -------------------------------------------------------------------------- */

type PanelData = { habits: Habit[]; completions: CompletionMap }

type OptimisticAction =
  | { type: "create"; habit: Habit }
  | { type: "toggle"; id: string; day: DayKey }
  | { type: "delete"; id: string }

function applyAction(state: PanelData, action: OptimisticAction): PanelData {
  switch (action.type) {
    case "create":
      return { ...state, habits: [...state.habits, action.habit] }

    case "toggle": {
      const current = state.completions[action.id] ?? []
      const next = current.includes(action.day)
        ? current.filter((day) => day !== action.day)
        : [...current, action.day]

      return {
        ...state,
        completions: { ...state.completions, [action.id]: next },
      }
    }

    case "delete": {
      const completions = { ...state.completions }
      delete completions[action.id]

      return {
        habits: state.habits.filter((habit) => habit.id !== action.id),
        completions,
      }
    }
  }
}

/* -------------------------------------------------------------------------- */
/*                                    Panel                                   */
/* -------------------------------------------------------------------------- */

export function HabitsPanel({
  habits,
  completions,
  serverToday,
  loadError,
}: {
  habits: Habit[]
  completions: CompletionMap
  serverToday: DayKey
  loadError: string | null
}) {
  const base = React.useMemo(
    () => ({ habits, completions }),
    [habits, completions]
  )

  const [optimistic, applyOptimistic] = React.useOptimistic(base, applyAction)
  const [, startTransition] = React.useTransition()
  const [actionError, setActionError] = React.useState<string | null>(null)

  const { today, tzOffset } = useLocalToday(serverToday)

  const views: HabitView[] = optimistic.habits.map((habit) =>
    deriveHabit(habit, optimistic.completions[habit.id] ?? [], today, tzOffset)
  )

  function run(
    optimisticAction: OptimisticAction,
    action: () => Promise<ActionResult>
  ) {
    startTransition(async () => {
      applyOptimistic(optimisticAction)
      const result = await action()
      setActionError(result.error)
    })
  }

  function onCreate(name: string, category: HabitCategory) {
    run(
      {
        type: "create",
        habit: {
          id: `optimistic:${crypto.randomUUID()}`,
          user_id: "",
          name,
          category,
          created_at: new Date().toISOString(),
          completed_today: false,
          streak_count: 0,
          last_completed_at: null,
        },
      },
      () => createHabit(name, category)
    )
  }

  function onToggle(id: string) {
    run({ type: "toggle", id, day: today }, () => toggleHabit(id, tzOffset))
  }

  function onDelete(id: string) {
    run({ type: "delete", id }, () => deleteHabit(id))
  }

  const groups = HABIT_CATEGORIES.map((category) => ({
    category,
    items: views.filter((view) => habitCategory(view.category) === category),
  }))

  const error = loadError ?? actionError

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <HabitComposer onCreate={onCreate} />

        {error ? (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        ) : null}

        {views.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No habits yet. Start sharpening.
          </p>
        ) : null}
      </div>

      {/* The four pillars, side by side — one column each, habits stacked. */}
      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {groups.map((group) => (
          <CategoryColumn
            key={group.category}
            category={group.category}
            items={group.items}
            onToggle={onToggle}
            onDelete={onDelete}
          />
        ))}
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*                                  Composer                                  */
/* -------------------------------------------------------------------------- */

function HabitComposer({
  onCreate,
}: {
  onCreate: (name: string, category: HabitCategory) => void
}) {
  const [value, setValue] = React.useState("")
  const [category, setCategory] =
    React.useState<HabitCategory>(DEFAULT_CATEGORY)

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const name = value.trim()
    if (!name) return

    onCreate(name, category)
    setValue("")
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex w-full max-w-3xl flex-col gap-2 md:flex-row md:items-center"
    >
      <Input
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Define a habit…"
        aria-label="New habit"
        autoComplete="off"
        maxLength={120}
        className="h-10 rounded-lg border-border bg-card/60 px-3.5 transition-colors hover:border-foreground/20 md:flex-1 dark:bg-card/60"
      />

      <CategoryPicker
        value={category}
        onChange={setCategory}
        className="md:w-[19rem]"
      />

      <Button
        type="submit"
        disabled={!value.trim()}
        className="h-10 shrink-0 px-4 transition-colors"
      >
        <Plus data-icon="inline-start" />
        Add
      </Button>
    </form>
  )
}

function CategoryPicker({
  value,
  onChange,
  className,
}: {
  value: HabitCategory
  onChange: (category: HabitCategory) => void
  className?: string
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Habit category"
      className={cn(
        "grid h-10 grid-cols-4 gap-1 rounded-lg border border-border bg-card/40 p-1",
        className
      )}
    >
      {HABIT_CATEGORIES.map((category) => {
        const meta = CATEGORY_META[category]
        const active = category === value

        return (
          <button
            key={category}
            type="button"
            role="radio"
            aria-checked={active}
            title={meta.blurb}
            onClick={() => onChange(category)}
            style={
              active
                ? {
                    backgroundColor: tint(meta.color, 16),
                    boxShadow: `inset 0 0 0 1px ${tint(meta.color, 40)}`,
                  }
                : undefined
            }
            className={cn(
              "rounded-md px-2 font-mono text-[0.6rem] tracking-[0.18em] uppercase transition-colors",
              active
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {meta.label}
          </button>
        )
      })}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*                              Category column                               */
/* -------------------------------------------------------------------------- */

function CategoryColumn({
  category,
  items,
  onToggle,
  onDelete,
}: {
  category: HabitCategory
  items: HabitView[]
  onToggle: (id: string) => void
  onDelete: (id: string) => void
}) {
  const meta = CATEGORY_META[category]
  const done = items.filter((item) => item.doneToday).length
  const ratio = items.length === 0 ? 0 : done / items.length

  return (
    <Card className="gap-0 overflow-hidden py-0">
      <header className="flex flex-col gap-2.5 bg-foreground/[0.02] px-3.5 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              aria-hidden
              className="size-1.5 shrink-0 rotate-45"
              style={{ backgroundColor: meta.color }}
            />
            <span className="truncate font-mono text-[0.6rem] tracking-[0.22em] text-muted-foreground uppercase">
              {meta.label}
            </span>
          </div>

          {items.length > 0 ? (
            <span className="shrink-0 font-mono text-[0.7rem] text-muted-foreground tabular-nums">
              <span className="text-foreground">{done}</span>/{items.length}
            </span>
          ) : null}
        </div>

        <div
          className="h-px overflow-hidden bg-border"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={items.length}
          aria-valuenow={done}
          aria-label={`${meta.label} habits completed today`}
        >
          <div
            className="h-full transition-[width] duration-500 ease-out"
            style={{ width: `${ratio * 100}%`, backgroundColor: meta.color }}
          />
        </div>
      </header>

      <div className="divide-y divide-border border-t border-border">
        {items.length === 0 ? (
          <p className="px-3.5 py-10 text-center font-mono text-[0.65rem] tracking-wider text-muted-foreground/50 lowercase">
            {meta.blurb}
          </p>
        ) : (
          items.map((view) => (
            <HabitItem
              key={view.id}
              habit={view}
              onToggle={onToggle}
              onDelete={onDelete}
            />
          ))
        )}
      </div>
    </Card>
  )
}

/* -------------------------------------------------------------------------- */
/*                                 Habit item                                 */
/* -------------------------------------------------------------------------- */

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
  const color = categoryMeta(habit.category).color

  return (
    <div
      className={cn(
        "group/habit px-3.5 py-3 transition-colors hover:bg-foreground/[0.025]",
        pending && "opacity-60"
      )}
    >
      <div className="flex items-center gap-2.5">
        <Checkbox
          checked={habit.doneToday}
          disabled={pending}
          onCheckedChange={() => onToggle(habit.id)}
          aria-label={`Mark ${habit.name} complete for today`}
          // The checkbox paints itself with --primary; rebinding it here tints
          // the tick to the habit's category without forking the component.
          style={{ "--primary": color } as React.CSSProperties}
          className="size-[1.125rem] shrink-0 rounded-[5px] transition-colors"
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
            "flex shrink-0 items-center gap-1 font-mono text-xs tabular-nums transition-colors",
            habit.streak > 0 ? "text-primary" : "text-muted-foreground/50"
          )}
        >
          <Flame className="size-3.5" />
          {habit.streak}
        </span>

        <Button
          variant="ghost"
          size="icon-xs"
          disabled={pending}
          aria-label={`Delete ${habit.name}`}
          onClick={() => onDelete(habit.id)}
          className="-mr-1 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover/habit:opacity-100 hover:text-destructive focus-visible:opacity-100 max-lg:opacity-100"
        >
          <Trash2 />
        </Button>
      </div>

      <div className="mt-2.5 flex items-end gap-2">
        <MonthGraph
          cells={habit.cells}
          color={color}
          label={`${habit.name}: ${habit.monthDone} of ${habit.monthTracked} days completed this month`}
          className="min-w-0 flex-1"
        />
        <span className="shrink-0 font-mono text-[0.6rem] leading-none text-muted-foreground tabular-nums">
          {habit.monthDone}/{habit.monthTracked}
        </span>
      </div>
    </div>
  )
}
