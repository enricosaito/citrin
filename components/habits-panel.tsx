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
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <HabitComposer onCreate={onCreate} />
        {error ? (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        ) : null}
      </div>

      <CategoryBoard groups={groups} />

      {views.length === 0 ? (
        <Card className="gap-0 py-0">
          <p className="px-6 py-14 text-center text-sm text-muted-foreground">
            No habits yet. Start sharpening.
          </p>
        </Card>
      ) : (
        <Card className="gap-0 overflow-hidden py-0">
          {groups
            .filter((group) => group.items.length > 0)
            .map((group, index) => (
              <section
                key={group.category}
                className={cn(index > 0 && "border-t border-border")}
              >
                <header className="flex items-center gap-2 bg-foreground/[0.02] px-4 py-2">
                  <span
                    aria-hidden
                    className="size-1.5 rotate-45"
                    style={{
                      backgroundColor: CATEGORY_META[group.category].color,
                    }}
                  />
                  <span className="font-mono text-[0.6rem] tracking-[0.22em] text-muted-foreground uppercase">
                    {CATEGORY_META[group.category].label}
                  </span>
                </header>

                <div className="divide-y divide-border border-t border-border">
                  {group.items.map((view) => (
                    <HabitItem
                      key={view.id}
                      habit={view}
                      onToggle={onToggle}
                      onDelete={onDelete}
                    />
                  ))}
                </div>
              </section>
            ))}
        </Card>
      )}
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
    <form onSubmit={handleSubmit} className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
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
      </div>

      <CategoryPicker value={category} onChange={setCategory} />
    </form>
  )
}

function CategoryPicker({
  value,
  onChange,
}: {
  value: HabitCategory
  onChange: (category: HabitCategory) => void
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Habit category"
      className="grid grid-cols-4 gap-1 rounded-lg border border-border bg-card/40 p-1"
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
              "rounded-md px-2 py-1.5 font-mono text-[0.6rem] tracking-[0.18em] uppercase transition-colors",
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
/*                               Category board                               */
/* -------------------------------------------------------------------------- */

function CategoryBoard({
  groups,
}: {
  groups: { category: HabitCategory; items: HabitView[] }[]
}) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {groups.map(({ category, items }) => {
        const meta = CATEGORY_META[category]
        const done = items.filter((item) => item.doneToday).length
        const ratio = items.length === 0 ? 0 : done / items.length

        return (
          <div
            key={category}
            className="flex flex-col gap-2.5 rounded-lg border border-border bg-card/40 p-3"
          >
            <div className="flex items-center gap-1.5">
              <span
                aria-hidden
                className="size-1.5 rotate-45"
                style={{ backgroundColor: meta.color }}
              />
              <span className="font-mono text-[0.6rem] tracking-[0.2em] text-muted-foreground uppercase">
                {meta.label}
              </span>
            </div>

            {items.length === 0 ? (
              <p className="font-mono text-xs text-muted-foreground/50">—</p>
            ) : (
              <p className="font-heading text-xl leading-none tabular-nums">
                {done}
                <span className="text-sm text-muted-foreground">
                  /{items.length}
                </span>
              </p>
            )}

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
                style={{
                  width: `${ratio * 100}%`,
                  backgroundColor: meta.color,
                }}
              />
            </div>
          </div>
        )
      })}
    </div>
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
        "group/habit px-4 py-3.5 transition-colors hover:bg-foreground/[0.025]",
        pending && "opacity-60"
      )}
    >
      <div className="flex items-center gap-3">
        <Checkbox
          checked={habit.doneToday}
          disabled={pending}
          onCheckedChange={() => onToggle(habit.id)}
          aria-label={`Mark ${habit.name} complete for today`}
          // The checkbox paints itself with --primary; rebinding it here tints
          // the tick to the habit's category without forking the component.
          style={{ "--primary": color } as React.CSSProperties}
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
            "flex shrink-0 items-center gap-1 font-mono text-xs tabular-nums transition-colors",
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
          className="-mr-1 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover/habit:opacity-100 hover:text-destructive focus-visible:opacity-100 max-sm:opacity-100"
        >
          <Trash2 />
        </Button>
      </div>

      <div className="mt-3 flex items-center gap-3 pl-[1.875rem]">
        <MonthGraph
          cells={habit.cells}
          color={color}
          label={`${habit.name}: ${habit.monthDone} of ${habit.monthTracked} days completed this month`}
          className="min-w-0 flex-1"
        />
        <span className="w-12 shrink-0 text-right font-mono text-[0.65rem] text-muted-foreground tabular-nums">
          {habit.monthDone}/{habit.monthTracked}
        </span>
      </div>
    </div>
  )
}
