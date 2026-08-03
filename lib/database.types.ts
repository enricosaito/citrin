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
          category: HabitCategory
          /** At most one per category per user; enforced by a partial index. */
          is_keystone: boolean
          /** Required for keystones, optional otherwise. */
          reason: string | null
          /** Repetitions a day that count as done. */
          target_count: number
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
          category?: HabitCategory
          is_keystone?: boolean
          reason?: string | null
          target_count?: number
          created_at?: string
          completed_today?: boolean
          streak_count?: number
          last_completed_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          category?: HabitCategory
          is_keystone?: boolean
          reason?: string | null
          target_count?: number
          created_at?: string
          completed_today?: boolean
          streak_count?: number
          last_completed_at?: string | null
        }
        Relationships: []
      }
      habit_completions: {
        Row: {
          habit_id: string
          user_id: string
          /** `YYYY-MM-DD`, already resolved in the user's local timezone. */
          day: string
          /** Repetitions logged that day. A zero is an absent row. */
          completed_count: number
          created_at: string
        }
        Insert: {
          habit_id: string
          /** Defaults to auth.uid() in Postgres. */
          user_id?: string
          day: string
          completed_count?: number
          created_at?: string
        }
        Update: {
          habit_id?: string
          user_id?: string
          day?: string
          completed_count?: number
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "habit_completions_habit_id_fkey"
            columns: ["habit_id"]
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: { [_ in never]: never }
    Functions: { [_ in never]: never }
    Enums: {
      habit_category: HabitCategory
    }
    CompositeTypes: { [_ in never]: never }
  }
}

/** Mirrors the `public.habit_category` enum. */
export type HabitCategory = "mind" | "body" | "craft" | "spirit"

export type Habit = Database["public"]["Tables"]["habits"]["Row"]
export type HabitCompletion =
  Database["public"]["Tables"]["habit_completions"]["Row"]
