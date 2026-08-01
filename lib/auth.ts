import { cache } from "react"
import { redirect } from "next/navigation"
import type { User } from "@supabase/supabase-js"

import { createClient } from "@/lib/supabaseServer"

/**
 * Verifies the session against Supabase rather than trusting the cookie.
 * `cache` collapses the repeat calls within a single render pass into one.
 */
export const getUser = cache(async (): Promise<User | null> => {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  return user
})

/** Use in any Server Component or Action that must not run signed out. */
export async function requireUser(): Promise<User> {
  const user = await getUser()
  if (!user) redirect("/login")

  return user
}
