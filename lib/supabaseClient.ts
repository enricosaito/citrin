import { createBrowserClient } from "@supabase/ssr"

import type { Database } from "@/lib/database.types"
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabaseEnv"

/**
 * Browser-side Supabase client. Reads and writes the same cookies the server
 * client uses, so a session established here is visible to Server Components.
 */
export function createClient() {
  return createBrowserClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY)
}
