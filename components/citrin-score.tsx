import type { ScoreBreakdown } from "@/lib/habits"

/**
 * The day's headline number. Weighted, so it can't be gamed by stacking
 * trivial habits: four keystones cleared outranks a dozen easy ones.
 */
export function CitrinScore({ breakdown }: { breakdown: ScoreBreakdown }) {
  const { score, earnedPoints, possiblePoints, completed, total } = breakdown
  const empty = total === 0

  return (
    <div className="flex shrink-0 flex-col items-end gap-2">
      <p className="font-mono text-[0.65rem] tracking-[0.28em] text-muted-foreground uppercase">
        Citrin Score
      </p>

      <div className="flex items-baseline gap-1.5">
        <span className="font-heading text-4xl leading-none tracking-tight tabular-nums">
          {empty ? "—" : score}
        </span>
        {empty ? null : (
          <span className="font-mono text-xs text-muted-foreground">/100</span>
        )}
      </div>

      <div
        className="h-0.5 w-40 overflow-hidden rounded-full bg-border"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={score}
        aria-label="Citrin Score"
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out"
          style={{ width: `${score}%` }}
        />
      </div>

      <p className="font-mono text-[0.6rem] tracking-wider text-muted-foreground tabular-nums">
        {empty
          ? "NO HABITS YET"
          : `${earnedPoints} / ${possiblePoints} PTS · ${completed}/${total} DONE`}
      </p>
    </div>
  )
}
