import { formatShortDate, type MonthCell } from "@/lib/habits"
import { cn } from "@/lib/utils"

/**
 * One square per day of the current month, left to right. Squares flex to fill
 * whatever width they're given, so a 28-day month and a 31-day month both span
 * the row cleanly.
 */
export function MonthGraph({
  cells,
  color,
  label,
  className,
}: {
  cells: MonthCell[]
  /** A CSS colour — the habit's category hue. */
  color: string
  label: string
  className?: string
}) {
  return (
    <div
      role="img"
      aria-label={label}
      // A tight gap keeps the cells readable when four columns share the width.
      className={cn("grid gap-[2px]", className)}
      style={{
        gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))`,
      }}
    >
      {cells.map((cell) => (
        <span
          key={cell.day}
          // `title` is the whole tooltip story here: the graph is decorative
          // detail, and the numbers beside it carry the accessible summary.
          title={`${formatShortDate(cell.day)} — ${
            cell.inactive ? "untracked" : cell.done ? "done" : "missed"
          }`}
          className={cn(
            "aspect-square rounded-[2px] transition-colors",
            cell.done
              ? "bg-(--cell)"
              : cell.inactive
                ? "bg-foreground/[0.045]"
                : "bg-foreground/[0.1]",
            cell.isToday && !cell.done && "ring-1 ring-(--cell) ring-inset"
          )}
          style={{ "--cell": color } as React.CSSProperties}
        />
      ))}
    </div>
  )
}
