import { LogOut } from "lucide-react"

import { Wordmark } from "@/components/brand"
import { HabitsPanel } from "@/components/habits-panel"
import { Button } from "@/components/ui/button"
import { signOut } from "@/lib/actions/auth"
import { requireUser } from "@/lib/auth"
import { createClient } from "@/lib/supabaseServer"

export default async function Page() {
  const user = await requireUser()
  const supabase = await createClient()

  // RLS scopes this to the signed-in user; no user_id filter needed.
  const { data, error } = await supabase
    .from("habits")
    .select("*")
    .order("created_at", { ascending: true })

  return (
    <main className="min-h-svh bg-background">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-10 px-6 py-16 sm:py-24">
        <header className="flex items-end justify-between gap-4 border-b border-border pb-6">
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

        <HabitsPanel habits={data ?? []} loadError={error?.message ?? null} />
      </div>
    </main>
  )
}
