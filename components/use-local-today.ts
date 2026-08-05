"use client"

import * as React from "react"

import { activeDayKey, localDayKey, type DayKey } from "@/lib/habits"

const noopSubscribe = () => () => {}

/**
 * The server renders in UTC because it has no way to know the visitor's
 * timezone. This returns that UTC day through SSR and hydration — so the two
 * passes always agree — then swaps in the real local day on the next render.
 */
export function useLocalToday(serverToday: DayKey): {
  /** The Citrin day: what "today" means under the 04:00 rule. */
  today: DayKey
  tzOffset: number
  hydrated: boolean
  /** True between midnight and 04:00, when today is still yesterday's date. */
  carryover: boolean
} {
  const hydrated = React.useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false
  )

  if (!hydrated) {
    return { today: serverToday, tzOffset: 0, hydrated, carryover: false }
  }

  const now = new Date()
  const tzOffset = now.getTimezoneOffset()
  const today = activeDayKey(now, tzOffset)

  return {
    today,
    tzOffset,
    hydrated,
    carryover: today !== localDayKey(now, tzOffset),
  }
}
