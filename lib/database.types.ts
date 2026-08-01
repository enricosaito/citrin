/**
 * Hand-maintained mirror of `supabase/migrations`.
 *
 * Regenerate with `supabase gen types typescript --linked > lib/database.types.ts`
 * once the CLI token has the privileges for it.
 */

export type Database = {
  public: {
    Tables: {
      habits: {
        Row: {
          id: string
          user_id: string
          name: string
          created_at: string
          completed_today: boolean
          streak_count: number
          last_completed_at: string | null
        }
        Insert: {
          id?: string
          /** Defaults to auth.uid() in Postgres. */
          user_id?: string
          name: string
          created_at?: string
          completed_today?: boolean
          streak_count?: number
          last_completed_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          created_at?: string
          completed_today?: boolean
          streak_count?: number
          last_completed_at?: string | null
        }
        Relationships: []
      }
    }
    Views: { [_ in never]: never }
    Functions: { [_ in never]: never }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}

export type Habit = Database["public"]["Tables"]["habits"]["Row"]
