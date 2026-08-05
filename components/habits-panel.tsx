"use client"

import * as React from "react"
import { Flame, Plus, Trash2 } from "lucide-react"

import {
  advanceHabit,
  createHabit,
  deleteHabit,
  updateHabit,
  type ActionResult,
} from "@/lib/actions/habits"
import type { Habit, HabitCategory } from "@/lib/database.types"
import {
  CATEGORY_META,
  categoryMeta,
  computeScore,
  deriveHabit,
  EMPTY_DRAFT,
  habitCategory,
  HABIT_CATEGORIES,
  nextCount,
  type CompletionMap,
  type DayKey,
  type HabitDraft,
  type HabitView,
} from "@/lib/habits"
import { CitrinScore } from "@/components/citrin-score"
import { HabitDialog } from "@/components/habit-dialog"
import { HabitHistoryDialog } from "@/components/habit-history-dialog"
import { MonthGraph } from "@/components/month-graph"
import { TodayStamp } from "@/components/today-stamp"
import { useLocalToday } from "@/components/use-local-today"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { cn, tint } from "@/lib/utils"

/* -------------------------------------------------------------------------- */
/*                              Optimistic state                              */
/* -------------------------------------------------------------------------- */

type PanelData = { habits: Habit[]; completions: CompletionMap }

type OptimisticAction =
  | { type: "create"; habit: Habit }
  | { type: "update"; habit: Habit }
  | { type: "advance"; id: string; day: DayKey; target: number }
  | { type: "delete"; id: string }

/**
 * Mirrors the database trigger: one keystone per category, last write wins.
 * Without this the UI would show two keystones until the server responded.
 */
function demoteRivals(habits: Habit[], promoted: Habit): Habit[] {
  if (!promoted.is_keystone) return habits

  return habits.map((habit) =>
    habit.id !== promoted.id &&
    habit.is_keystone &&
    habit.category === promoted.category
      ? { ...habit, is_keystone: false }
      : habit
  )
}

function applyAction(state: PanelData, action: OptimisticAction): PanelData {
  switch (action.type) {
    case "create":
      return {
        ...state,
        habits: [...demoteRivals(state.habits, action.habit), action.habit],
      }

    case "update":
      return {
        ...state,
        habits: demoteRivals(state.habits, action.habit).map((habit) =>
          habit.id === action.habit.id ? action.habit : habit
        ),
      }

    case "advance": {
      const counts = { ...(state.completions[action.id] ?? {}) }
      const next = nextCount(counts[action.day] ?? 0, action.target)

      if (next === 0) delete counts[action.day]
      else counts[action.day] = next

      return {
        ...state,
        completions: { ...state.completions, [action.id]: counts },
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

function optimisticHabit(draft: HabitDraft): Habit {
  return {
    id: `optimistic:${crypto.randomUUID()}`,
    user_id: "",
    name: draft.name,
    category: draft.category,
    is_keystone: draft.isKeystone,
    reason: draft.reason || null,
    target_count: draft.targetCount,
    created_at: new Date().toISOString(),
    completed_today: false,
    streak_count: 0,
    last_completed_at: null,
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

  // null while closed. Mount-on-open means the form always starts from the
  // right row without an effect to resynchronise it.
  const [editing, setEditing] = React.useState<{ habit: Habit | null } | null>(
    null
  )

  // The history dialog holds an id, not a snapshot, so the calendar it draws
  // stays live as taps land optimistically.
  const [historyId, setHistoryId] = React.useState<string | null>(null)

  const { today, tzOffset } = useLocalToday(serverToday)

  const views: HabitView[] = optimistic.habits.map((habit) =>
    deriveHabit(habit, optimistic.completions[habit.id] ?? {}, today, tzOffset)
  )

  const historyView = views.find((view) => view.id === historyId) ?? null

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

  function onCreate(draft: HabitDraft) {
    run({ type: "create", habit: optimisticHabit(draft) }, () =>
      createHabit(draft)
    )
  }

  function onUpdate(habit: Habit, draft: HabitDraft) {
    run(
      {
        type: "update",
        habit: {
          ...habit,
          name: draft.name,
          category: draft.category,
          is_keystone: draft.isKeystone,
          reason: draft.reason || null,
          target_count: draft.targetCount,
        },
      },
      () => updateHabit(habit.id, draft)
    )
  }

  /** `day` defaults to today; the history dialog passes an earlier one. */
  function onAdvance(view: HabitView, day: DayKey = today) {
    run({ type: "advance", id: view.id, day, target: view.target }, () =>
      advanceHabit(view.id, tzOffset, day)
    )
  }

  function onDelete(id: string) {
    run({ type: "delete", id }, () => deleteHabit(id))
  }

  const keystones: Partial<Record<HabitCategory, Habit>> = {}
  for (const habit of optimistic.habits) {
    if (habit.is_keystone) keystones[habitCategory(habit.category)] = habit
  }

  const groups = HABIT_CATEGORIES.map((category) => ({
    category,
    // The keystone leads its column; everything else keeps creation order.
    items: views
      .filter((view) => habitCategory(view.category) === category)
      .sort((a, b) => Number(b.is_keystone) - Number(a.is_keystone)),
  }))

  const error = loadError ?? actionError

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-6 border-b border-border pb-6">
        <TodayStamp serverToday={serverToday} />
        <CitrinScore breakdown={computeScore(views)} />
      </header>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button
          type="button"
          className="h-10 px-4"
          onClick={() => setEditing({ habit: null })}
        >
          <Plus data-icon="inline-start" />
          New habit
        </Button>

        {views.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No habits yet. Start sharpening.
          </p>
        ) : null}

        {error ? (
          <p role="alert" className="text-xs text-destructive">
            {error}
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
            onCreate={onCreate}
            onAdvance={onAdvance}
            onEdit={(habit) => setEditing({ habit })}
            onHistory={(id) => setHistoryId(id)}
            onDelete={onDelete}
          />
        ))}
      </div>

      {editing ? (
        <HabitDialog
          habit={editing.habit}
          keystones={keystones}
          onClose={() => setEditing(null)}
          onSubmit={(draft) => {
            if (editing.habit) onUpdate(editing.habit, draft)
            else onCreate(draft)
          }}
        />
      ) : null}

      {historyView ? (
        <HabitHistoryDialog
          habit={historyView}
          today={today}
          onAdvance={onAdvance}
          onClose={() => setHistoryId(null)}
        />
      ) : null}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*                              Category column                               */
/* -------------------------------------------------------------------------- */

function CategoryColumn({
  category,
  items,
  onCreate,
  onAdvance,
  onEdit,
  onHistory,
  onDelete,
}: {
  category: HabitCategory
  items: HabitView[]
  onCreate: (draft: HabitDraft) => void
  onAdvance: (view: HabitView) => void
  onEdit: (habit: Habit) => void
  onHistory: (id: string) => void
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
          <p className="px-3.5 py-7 text-center font-mono text-[0.65rem] tracking-wider text-muted-foreground/50 lowercase">
            {meta.blurb}
          </p>
        ) : (
          items.map((view) => (
            <HabitItem
              key={view.id}
              habit={view}
              onAdvance={onAdvance}
              onEdit={onEdit}
              onHistory={onHistory}
              onDelete={onDelete}
            />
          ))
        )}
      </div>

      <div className="border-t border-border p-2">
        <QuickAdd category={category} onCreate={onCreate} />
      </div>
    </Card>
  )
}

/**
 * The dashed call-to-action at the foot of a column. Opens in place rather
 * than through the dialog, because the common case is a plain habit with a
 * name — everything else has a default worth keeping.
 */
function QuickAdd({
  category,
  onCreate,
}: {
  category: HabitCategory
  onCreate: (draft: HabitDraft) => void
}) {
  const [open, setOpen] = React.useState(false)
  const [value, setValue] = React.useState("")

  const meta = CATEGORY_META[category]

  // Traced in the category's own hue, held back at rest and brought up to full
  // strength on hover.
  const palette = {
    "--edge": tint(meta.color, 35),
    "--edge-strong": tint(meta.color, 75),
    "--wash": tint(meta.color, 8),
    "--ink": tint(meta.color, 75),
  } as React.CSSProperties

  function close() {
    setOpen(false)
    setValue("")
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const name = value.trim()
    if (!name) return

    onCreate({ ...EMPTY_DRAFT, name, category })
    setValue("")
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        style={palette}
        className="flex w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-(--edge) px-2 py-2.5 text-center font-mono text-[0.6rem] leading-tight tracking-[0.08em] text-(--ink) uppercase transition-colors hover:border-(--edge-strong) hover:bg-(--wash) hover:text-(--edge-strong) focus-visible:border-(--edge-strong) focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Plus className="size-3 shrink-0" />
        Track new {meta.label} habit
      </button>
    )
  }

  return (
    <form onSubmit={handleSubmit} style={palette}>
      <Input
        autoFocus
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") close()
        }}
        // Clicking away from an untouched field is a cancel; a half-typed one
        // stays put so a stray click doesn't lose the text.
        onBlur={() => {
          if (!value.trim()) close()
        }}
        placeholder={`New ${meta.label.toLowerCase()} habit…`}
        aria-label={`Track new ${meta.label} habit`}
        autoComplete="off"
        maxLength={120}
        className="h-9 rounded-md border-(--edge) bg-card/60 px-2.5 text-sm transition-colors hover:border-(--edge-strong) focus-visible:border-(--edge-strong) dark:bg-card/60"
      />
    </form>
  )
}

/* -------------------------------------------------------------------------- */
/*                                 Habit item                                 */
/* -------------------------------------------------------------------------- */

function HabitItem({
  habit,
  onAdvance,
  onEdit,
  onHistory,
  onDelete,
}: {
  habit: HabitView
  onAdvance: (view: HabitView) => void
  onEdit: (habit: Habit) => void
  onHistory: (id: string) => void
  onDelete: (id: string) => void
}) {
  // Rows still being created upstream have no real id to act on yet.
  const pending = habit.id.startsWith("optimistic:")
  const color = categoryMeta(habit.category).color

  const palette = {
    "--edge": tint(color, 70),
    "--wash": tint(color, 5),
    "--ink": tint(color, 85),
  } as React.CSSProperties

  return (
    <div
      style={palette}
      className={cn(
        "group/habit relative px-3.5 py-3 transition-colors hover:bg-foreground/[0.025]",
        habit.is_keystone && "bg-(--wash)",
        pending && "opacity-60"
      )}
    >
      {habit.is_keystone ? (
        <span
          aria-hidden
          className="absolute inset-y-0 left-0 w-0.5 bg-(--edge)"
        />
      ) : null}

      <div className="flex items-center gap-2.5">
        {/* Fixed width so names line up whether the control is a box or a counter. */}
        <span className="flex w-9 shrink-0 items-center">
          {habit.target > 1 ? (
            <RepCounter
              habit={habit}
              disabled={pending}
              onAdvance={onAdvance}
            />
          ) : (
            <Checkbox
              checked={habit.doneToday}
              disabled={pending}
              onCheckedChange={() => onAdvance(habit)}
              aria-label={`Mark ${habit.name} complete for today`}
              // The checkbox paints itself with --primary; rebinding it here
              // tints the tick to the category without forking the component.
              style={{ "--primary": color } as React.CSSProperties}
              className="size-[1.125rem] rounded-[5px] transition-colors"
            />
          )}
        </span>

        <button
          type="button"
          disabled={pending}
          onClick={() => onEdit(habit)}
          title={`Edit ${habit.name}`}
          className={cn(
            "min-w-0 flex-1 truncate text-left text-sm transition-colors hover:text-primary",
            habit.doneToday ? "text-muted-foreground" : "text-foreground"
          )}
        >
          {habit.name}
        </button>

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

      {habit.is_keystone || habit.reason ? (
        <div className="mt-2 flex items-center gap-1.5">
          {habit.is_keystone ? (
            <Badge
              variant="outline"
              className="h-4 shrink-0 border-(--edge) px-1.5 font-mono text-[0.5rem] tracking-[0.14em] text-(--ink) uppercase"
            >
              Keystone
            </Badge>
          ) : null}

          {habit.reason ? (
            <span
              title={habit.reason}
              className="min-w-0 flex-1 truncate text-[0.7rem] text-muted-foreground"
            >
              {habit.reason}
            </span>
          ) : null}
        </div>
      ) : null}

      {/* The month strip doubles as the way in: the squares are too small to
          tap individually, so the whole row opens a full calendar. */}
      <button
        type="button"
        disabled={pending}
        onClick={() => onHistory(habit.id)}
        title={`${habit.name} — open the month to mark a day you missed`}
        aria-label={`${habit.name}: ${habit.monthDone} of ${habit.monthTracked} days this month. Open history to mark past days.`}
        className="-mx-1 mt-2.5 flex w-[calc(100%+0.5rem)] items-end gap-2 rounded-md px-1 py-1 transition-colors hover:bg-foreground/[0.04] focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <MonthGraph
          cells={habit.cells}
          target={habit.target}
          color={color}
          className="min-w-0 flex-1"
        />
        <span className="shrink-0 font-mono text-[0.6rem] leading-none text-muted-foreground tabular-nums">
          {habit.monthDone}/{habit.monthTracked}
        </span>
      </button>
    </div>
  )
}

/** Multi-rep habits get a counter instead of a box: tap to advance, tap past
 * the target to clear the day. */
function RepCounter({
  habit,
  disabled,
  onAdvance,
}: {
  habit: HabitView
  disabled: boolean
  onAdvance: (view: HabitView) => void
}) {
  const color = categoryMeta(habit.category).color

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onAdvance(habit)}
      aria-label={`${habit.name}: ${habit.count} of ${habit.target} today. Log one more.`}
      title={
        habit.doneToday
          ? "Target met — tap to clear today"
          : `${habit.count} of ${habit.target} today`
      }
      style={{
        borderColor: habit.doneToday ? color : tint(color, 45),
        backgroundColor: habit.doneToday ? color : "transparent",
        color: habit.doneToday ? "var(--primary-foreground)" : undefined,
      }}
      className={cn(
        "flex h-[1.125rem] w-9 items-center justify-center rounded-[5px] border font-mono text-[0.6rem] tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        !habit.doneToday && "text-muted-foreground hover:text-foreground"
      )}
    >
      {habit.count}/{habit.target}
    </button>
  )
}
