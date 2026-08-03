"use client"

import type { HabitCategory } from "@/lib/database.types"
import { CATEGORY_META, HABIT_CATEGORIES } from "@/lib/habits"
import { cn, tint } from "@/lib/utils"

/** A four-segment control — the categories are fixed, so they all stay visible. */
export function CategoryPicker({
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
