import { cookies } from "next/headers"
import { createServerClient } from "@supabase/ssr"

import type { Database } from "@/lib/database.types"
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabaseEnv"

/**
 * Supabase client for Server Components, Server Actions, and Route Handlers.
 * Always create it per request — never hoist it into a module-level singleton,
 * or one visitor's session leaks into another's request.
 */
export async function createClient() {
  const cookieStore = await cookies()

  return createServerClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options)
          }
        } catch {
          // Server Components can't set cookies. Harmless: the proxy already
          // refreshed the session for this request.
        }
      },
    },
  })
}
