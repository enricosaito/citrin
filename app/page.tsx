import { AppShell } from "@/components/app-shell"
import { HabitsPanel } from "@/components/habits-panel"
import { requireUser } from "@/lib/auth"
import {
  activeDayKey,
  HISTORY_WINDOW_DAYS,
  shiftDay,
  type CompletionMap,
} from "@/lib/habits"
import { createClient } from "@/lib/supabaseServer"

export default async function Page() {
  const user = await requireUser()
  const supabase = await createClient()

  // The server can't know the visitor's timezone, so it renders in UTC and the
  // client corrects to the local day once it hydrates.
  const serverToday = activeDayKey(new Date(), 0)

  /*
   * Two queries for the whole page, whatever the habit count — the score, the
   * streaks and every month graph are folds over this same data. Fetching
   * per-habit history, or asking the database for the score separately, would
   * be the N+1 this avoids.
   *
   * RLS scopes both of these to the signed-in user; no user_id filter needed.
   */
  const [habitsResult, completionsResult] = await Promise.all([
    supabase
      .from("habits")
      .select("*")
      .order("created_at", { ascending: true }),
    supabase
      .from("habit_completions")
      .select("habit_id, day, completed_count")
      .gte("day", shiftDay(serverToday, -HISTORY_WINDOW_DAYS)),
  ])

  const completions: CompletionMap = {}
  for (const row of completionsResult.data ?? []) {
    ;(completions[row.habit_id] ??= {})[row.day] = row.completed_count
  }

  const error = habitsResult.error ?? completionsResult.error

  return (
    <AppShell email={user.email}>
      <HabitsPanel
        habits={habitsResult.data ?? []}
        completions={completions}
        serverToday={serverToday}
        loadError={error?.message ?? null}
      />
    </AppShell>
  )
}
