"use client"

import * as React from "react"

import { localDayKey, type DayKey } from "@/lib/habits"

const noopSubscribe = () => () => {}

/**
 * The server renders in UTC because it has no way to know the visitor's
 * timezone. This returns that UTC day through SSR and hydration — so the two
 * passes always agree — then swaps in the real local day on the next render.
 */
export function useLocalToday(serverToday: DayKey): {
  today: DayKey
  tzOffset: number
  hydrated: boolean
} {
  const hydrated = React.useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false
  )

  if (!hydrated) return { today: serverToday, tzOffset: 0, hydrated }

  const now = new Date()
  const tzOffset = now.getTimezoneOffset()

  return { today: localDayKey(now, tzOffset), tzOffset, hydrated }
}
