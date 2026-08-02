import * as React from "react"
import { LogOut } from "lucide-react"

import { Wordmark } from "@/components/brand"
import { Button } from "@/components/ui/button"
import { signOut } from "@/lib/actions/auth"

/**
 * The chrome: a fixed rail on wide screens, a plain top bar below `lg`. Shared
 * by the page and its loading state so the wordmark doesn't jump between them.
 */
export function AppShell({
  email,
  children,
}: {
  email?: string | null
  children: React.ReactNode
}) {
  return (
    <div className="flex min-h-svh flex-col bg-background lg:flex-row">
      <aside className="flex shrink-0 items-center justify-between gap-4 border-b border-border px-5 py-4 sm:px-8 lg:sticky lg:top-0 lg:h-svh lg:w-56 lg:flex-col lg:items-stretch lg:border-r lg:border-b-0 lg:px-6 lg:py-10">
        <Wordmark />

        <div className="flex items-center gap-2 lg:mt-auto lg:flex-col lg:items-stretch lg:gap-2">
          {email ? (
            <span className="hidden max-w-[20ch] truncate font-mono text-[0.7rem] text-muted-foreground sm:block lg:max-w-none lg:px-2">
              {email}
            </span>
          ) : null}

          <form action={signOut}>
            <Button
              type="submit"
              variant="ghost"
              size="sm"
              aria-label="Sign out"
              className="w-full justify-start gap-2 px-2 text-muted-foreground transition-colors hover:text-foreground"
            >
              <LogOut />
              <span className="hidden lg:inline">Sign out</span>
            </Button>
          </form>
        </div>
      </aside>

      <main className="min-w-0 flex-1">
        <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-8 px-5 py-8 sm:px-8 lg:px-10 lg:py-12">
          {children}
        </div>
      </main>
    </div>
  )
}
