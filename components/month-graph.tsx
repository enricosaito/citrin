import { formatShortDate, type MonthCell } from "@/lib/habits"
import { cn, tint } from "@/lib/utils"

function describe(cell: MonthCell, target: number): string {
  if (cell.inactive) return "untracked"
  if (cell.done) return target > 1 ? `${cell.count}/${target} — done` : "done"
  if (cell.partial) return `${cell.count}/${target}`
  return "missed"
}

/**
 * One square per day of the current month, left to right. Squares flex to fill
 * whatever width they're given, so a 28-day month and a 31-day month both span
 * the row cleanly. Days short of their target read as a dimmer fill rather than
 * as a miss.
 */
export function MonthGraph({
  cells,
  target,
  color,
  className,
}: {
  cells: MonthCell[]
  target: number
  /** A CSS colour — the habit's category hue. */
  color: string
  className?: string
}) {
  return (
    <div
      // Decorative: the control wrapping this carries the accessible summary,
      // and the readable version of the month lives in the history dialog.
      aria-hidden
      // A tight gap keeps the cells readable when four columns share the width.
      className={cn("grid gap-[2px]", className)}
      style={
        {
          gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))`,
          "--cell": color,
          "--cell-soft": tint(color, 42),
        } as React.CSSProperties
      }
    >
      {cells.map((cell) => (
        <span
          key={cell.day}
          // `title` is the whole tooltip story here: the graph is decorative
          // detail, and the numbers beside it carry the accessible summary.
          title={`${formatShortDate(cell.day)} — ${describe(cell, target)}`}
          className={cn(
            "aspect-square rounded-[2px] transition-colors",
            cell.done
              ? "bg-(--cell)"
              : cell.partial
                ? "bg-(--cell-soft)"
                : cell.inactive
                  ? "bg-foreground/[0.045]"
                  : "bg-foreground/[0.1]",
            cell.isToday && !cell.done && "ring-1 ring-(--cell) ring-inset"
          )}
        />
      ))}
    </div>
  )
}
