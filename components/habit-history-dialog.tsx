"use client"

import * as React from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  buildMonth,
  categoryMeta,
  DAY_START_HOUR,
  formatMonth,
  formatShortDate,
  HISTORY_WINDOW_DAYS,
  monthKey,
  shiftDay,
  shiftMonth,
  weekdayIndex,
  type DayKey,
  type HabitView,
  type MonthCell,
} from "@/lib/habits"
import { cn, tint } from "@/lib/utils"

const WEEKDAY_INITIALS = ["S", "M", "T", "W", "T", "F", "S"]

/**
 * A month at a time, with every past day tappable — for the evening you did
 * the work and forgot to mark it. Taps run through the same wrap-at-target
 * rule as the card itself, so a single tap toggles a plain habit and cycles a
 * multi-rep one.
 */
export function HabitHistoryDialog({
  habit,
  today,
  onAdvance,
  onClose,
}: {
  habit: HabitView
  today: DayKey
  onAdvance: (habit: HabitView, day: DayKey) => void
  onClose: () => void
}) {
  const [anchor, setAnchor] = React.useState<DayKey>(today)

  const color = categoryMeta(habit.category).color

  // Nothing before the habit existed, and nothing older than the history the
  // page actually loaded — editing a day we can't see would clobber it.
  const oldest = shiftDay(today, -HISTORY_WINDOW_DAYS)
  const floor = habit.createdDay > oldest ? habit.createdDay : oldest

  const cells = buildMonth(habit.counts, habit.target, anchor, today, floor)
  const done = cells.filter((cell) => cell.done).length
  const tracked = cells.filter((cell) => !cell.inactive).length

  const canGoBack = monthKey(anchor) > monthKey(floor)
  const canGoForward = monthKey(anchor) < monthKey(today)

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        className="sm:max-w-sm"
        style={
          {
            "--cell": color,
            "--cell-soft": tint(color, 40),
          } as React.CSSProperties
        }
      >
        <DialogHeader>
          <DialogTitle className="truncate pr-8">{habit.name}</DialogTitle>
          <DialogDescription>
            Tap any past day to log it. The day turns over at{" "}
            {String(DAY_START_HOUR).padStart(2, "0")}:00, not midnight.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Previous month"
            disabled={!canGoBack}
            onClick={() => setAnchor(shiftMonth(anchor, -1))}
          >
            <ChevronLeft />
          </Button>

          <span className="font-mono text-[0.7rem] tracking-[0.14em] text-muted-foreground uppercase tabular-nums">
            {formatMonth(anchor)}
          </span>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Next month"
            disabled={!canGoForward}
            onClick={() => setAnchor(shiftMonth(anchor, 1))}
          >
            <ChevronRight />
          </Button>
        </div>

        <div>
          <div className="grid grid-cols-7 gap-1">
            {WEEKDAY_INITIALS.map((initial, index) => (
              <span
                key={index}
                aria-hidden
                className="pb-1 text-center font-mono text-[0.6rem] text-muted-foreground/60"
              >
                {initial}
              </span>
            ))}

            {/* Push the 1st under its weekday. */}
            {Array.from({ length: weekdayIndex(cells[0].day) }, (_, index) => (
              <span key={`pad-${index}`} />
            ))}

            {cells.map((cell) => (
              <DayButton
                key={cell.day}
                cell={cell}
                target={habit.target}
                onSelect={() => onAdvance(habit, cell.day)}
              />
            ))}
          </div>

          <p className="mt-3 font-mono text-[0.65rem] tracking-wider text-muted-foreground tabular-nums">
            {done}/{tracked} DAYS
            {habit.target > 1 ? ` · TARGET ${habit.target}×` : ""}
          </p>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function DayButton({
  cell,
  target,
  onSelect,
}: {
  cell: MonthCell
  target: number
  onSelect: () => void
}) {
  const date = Number(cell.day.slice(8))

  // Days beyond today or before the habit existed aren't misses — they're
  // simply not part of its record, so they don't invite a tap either.
  if (cell.inactive) {
    return (
      <span className="flex aspect-square items-center justify-center rounded-md font-mono text-[0.7rem] text-muted-foreground/25 tabular-nums">
        {date}
      </span>
    )
  }

  const label =
    target > 1
      ? `${formatShortDate(cell.day)}: ${cell.count} of ${target}. Log one more.`
      : `${formatShortDate(cell.day)}: ${cell.done ? "done" : "not done"}. Toggle.`

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-label={label}
      aria-pressed={cell.done}
      className={cn(
        "flex aspect-square flex-col items-center justify-center rounded-md font-mono text-[0.7rem] tabular-nums transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        cell.done
          ? "bg-(--cell) text-primary-foreground"
          : cell.partial
            ? "bg-(--cell-soft) text-foreground"
            : "bg-foreground/[0.06] text-muted-foreground hover:bg-foreground/[0.12] hover:text-foreground",
        cell.isToday && !cell.done && "ring-1 ring-(--cell) ring-inset"
      )}
    >
      {date}
      {target > 1 && cell.count > 0 ? (
        <span className="text-[0.5rem] leading-none opacity-80">
          {cell.count}/{target}
        </span>
      ) : null}
    </button>
  )
}
