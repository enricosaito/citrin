import { LogOut } from "lucide-react"

import { Wordmark } from "@/components/brand"
import { HabitsPanel, type CompletionMap } from "@/components/habits-panel"
import { TodayStamp } from "@/components/today-stamp"
import { Button } from "@/components/ui/button"
import { signOut } from "@/lib/actions/auth"
import { requireUser } from "@/lib/auth"
import { HISTORY_WINDOW_DAYS, shiftDay } from "@/lib/habits"
import { createClient } from "@/lib/supabaseServer"

export default async function Page() {
  const user = await requireUser()
  const supabase = await createClient()

  // The server can't know the visitor's timezone, so it renders in UTC and the
  // client corrects to the local day once it hydrates.
  const serverToday = new Date().toISOString().slice(0, 10)

  // RLS scopes both of these to the signed-in user; no user_id filter needed.
  const [habitsResult, completionsResult] = await Promise.all([
    supabase
      .from("habits")
      .select("*")
      .order("created_at", { ascending: true }),
    supabase
      .from("habit_completions")
      .select("habit_id, day")
      .gte("day", shiftDay(serverToday, -HISTORY_WINDOW_DAYS)),
  ])

  const completions: CompletionMap = {}
  for (const row of completionsResult.data ?? []) {
    ;(completions[row.habit_id] ??= []).push(row.day)
  }

  const error = habitsResult.error ?? completionsResult.error

  return (
    <main className="min-h-svh bg-background">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-6 py-16 sm:py-24">
        <header className="flex items-end justify-between gap-4">
          <Wordmark />

          <form action={signOut} className="flex items-center gap-3">
            <span className="hidden max-w-[16ch] truncate font-mono text-[0.7rem] text-muted-foreground sm:block">
              {user.email}
            </span>
            <Button
              type="submit"
              variant="ghost"
              size="icon-sm"
              aria-label="Sign out"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              <LogOut />
            </Button>
          </form>
        </header>

        <TodayStamp serverToday={serverToday} />

        <HabitsPanel
          habits={habitsResult.data ?? []}
          completions={completions}
          serverToday={serverToday}
          loadError={error?.message ?? null}
        />
      </div>
    </main>
  )
}
