"use client"

import { useLocalToday } from "@/components/use-local-today"
import {
  formatLongDate,
  monthDays,
  weekdayName,
  type DayKey,
} from "@/lib/habits"

/** Today's date, plus how far into the month the graphs below are reading. */
export function TodayStamp({ serverToday }: { serverToday: DayKey }) {
  const { today } = useLocalToday(serverToday)

  const dayOfMonth = Number(today.slice(8))
  const daysInMonth = monthDays(today).length
  const elapsed = dayOfMonth / daysInMonth

  return (
    <div className="flex items-end justify-between gap-6 border-b border-border pb-6">
      <div className="min-w-0">
        <p className="font-mono text-[0.65rem] tracking-[0.28em] text-muted-foreground uppercase">
          {weekdayName(today)}
        </p>
        <p className="mt-2 truncate font-heading text-2xl leading-none tracking-tight">
          {formatLongDate(today)}
        </p>
      </div>

      <div className="flex shrink-0 flex-col items-end gap-2">
        <p className="font-mono text-[0.65rem] tracking-[0.2em] text-muted-foreground tabular-nums">
          DAY {String(dayOfMonth).padStart(2, "0")} / {daysInMonth}
        </p>
        <div
          className="h-px w-24 overflow-hidden bg-border lg:w-40"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={daysInMonth}
          aria-valuenow={dayOfMonth}
          aria-label="Days elapsed this month"
        >
          <div
            className="h-full bg-muted-foreground"
            style={{ width: `${elapsed * 100}%` }}
          />
        </div>
      </div>
    </div>
  )
}
