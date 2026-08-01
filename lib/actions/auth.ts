"use server"

import { revalidatePath } from "next/cache"
import { headers } from "next/headers"
import { redirect } from "next/navigation"

import { createClient } from "@/lib/supabaseServer"

export type AuthState = {
  error?: string
  notice?: string
}

function readCredentials(formData: FormData) {
  return {
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
  }
}

async function siteOrigin() {
  const headerList = await headers()
  const host = headerList.get("host") ?? "localhost:3000"
  const protocol = host.startsWith("localhost") ? "http" : "https"

  return `${protocol}://${host}`
}

export async function signIn(
  _previous: AuthState,
  formData: FormData
): Promise<AuthState> {
  const { email, password } = readCredentials(formData)
  if (!email || !password) {
    return { error: "Enter your email and password." }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) return { error: error.message }

  // The layout renders the signed-in shell, so its cache has to drop too.
  revalidatePath("/", "layout")
  redirect("/")
}

export async function signUp(
  _previous: AuthState,
  formData: FormData
): Promise<AuthState> {
  const { email, password } = readCredentials(formData)
  if (!email || !password) {
    return { error: "Enter your email and password." }
  }
  if (password.length < 6) {
    return { error: "Passwords need at least 6 characters." }
  }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${await siteOrigin()}/auth/confirm` },
  })

  if (error) return { error: error.message }

  // With email confirmations enabled (the Supabase default) there's no session
  // yet — the user has to click through the link first.
  if (!data.session) {
    return { notice: `Confirmation sent to ${email}. Check your inbox.` }
  }

  revalidatePath("/", "layout")
  redirect("/")
}

export async function signOut() {
  const supabase = await createClient()
  await supabase.auth.signOut()

  revalidatePath("/", "layout")
  redirect("/login")
}
