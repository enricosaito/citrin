import { AppShell } from "@/components/app-shell"
import { HabitsPanel, type CompletionMap } from "@/components/habits-panel"
import { TodayStamp } from "@/components/today-stamp"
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
    <AppShell email={user.email}>
      <TodayStamp serverToday={serverToday} />

      <HabitsPanel
        habits={habitsResult.data ?? []}
        completions={completions}
        serverToday={serverToday}
        loadError={error?.message ?? null}
      />
    </AppShell>
  )
}
