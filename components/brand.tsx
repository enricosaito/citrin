import { cn } from "@/lib/utils"

/** The Citrin lockup: gold facet, wordmark, and motto. */
export function Wordmark({
  centered = false,
  className,
}: {
  centered?: boolean
  className?: string
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2",
        centered && "items-center",
        className
      )}
    >
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden
          className="size-2 rotate-45 bg-primary shadow-[0_0_12px_var(--primary)]"
        />
        <span className="font-heading text-2xl leading-none font-medium tracking-tight">
          Citrin
        </span>
      </div>
      <p
        className={cn(
          "font-mono text-[0.7rem] tracking-[0.28em] text-muted-foreground uppercase",
          !centered && "pl-[1.125rem]"
        )}
      >
        Become Sharp
      </p>
    </div>
  )
}
