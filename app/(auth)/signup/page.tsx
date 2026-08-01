import type { Metadata } from "next"

import { AuthForm, AuthFooterLink } from "@/components/auth-form"
import { signUp } from "@/lib/actions/auth"

export const metadata: Metadata = { title: "Create account — Citrin" }

export default function SignupPage() {
  return (
    <AuthForm
      action={signUp}
      submitLabel="Create account"
      pendingLabel="Creating…"
      passwordAutoComplete="new-password"
      footer={
        <>
          Already sharpening?{" "}
          <AuthFooterLink href="/login">Sign in</AuthFooterLink>
        </>
      }
    />
  )
}
