"use client"

import { useLocalToday } from "@/components/use-local-today"
import {
  DAY_START_HOUR,
  formatLongDate,
  monthDays,
  weekdayName,
  type DayKey,
} from "@/lib/habits"

/** Today's date, plus how far into the month the graphs below are reading. */
export function TodayStamp({ serverToday }: { serverToday: DayKey }) {
  const { today, carryover } = useLocalToday(serverToday)

  const dayOfMonth = Number(today.slice(8))
  const daysInMonth = monthDays(today).length

  return (
    <div className="min-w-0">
      <p className="font-mono text-[0.65rem] tracking-[0.28em] text-muted-foreground uppercase">
        {weekdayName(today)}
      </p>
      <p className="mt-2 truncate font-heading text-2xl leading-none tracking-tight">
        {formatLongDate(today)}
      </p>
      <p className="mt-2 font-mono text-[0.65rem] tracking-[0.2em] text-muted-foreground tabular-nums">
        DAY {String(dayOfMonth).padStart(2, "0")} / {daysInMonth}
        {/* Past midnight the date above reads as yesterday, which is correct
            but surprising — say why before it's mistaken for a bug. */}
        {carryover ? (
          <span className="ml-2 tracking-normal normal-case">
            · still logging last night until{" "}
            {String(DAY_START_HOUR).padStart(2, "0")}:00
          </span>
        ) : null}
      </p>
    </div>
  )
}
