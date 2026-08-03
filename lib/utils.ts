import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Weakens a colour towards the page behind it. `color-mix` in oklab keeps the
 * hue honest at low percentages, where plain alpha tends to go muddy.
 */
export function tint(color: string, percent: number) {
  return `color-mix(in oklab, ${color} ${percent}%, transparent)`
}
