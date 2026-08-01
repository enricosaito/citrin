import type { Metadata } from "next"

import { AuthForm, AuthFooterLink } from "@/components/auth-form"
import { signIn } from "@/lib/actions/auth"

export const metadata: Metadata = { title: "Sign in — Citrin" }

export default function LoginPage() {
  return (
    <AuthForm
      action={signIn}
      submitLabel="Sign in"
      pendingLabel="Signing in…"
      footer={
        <>
          No account yet?{" "}
          <AuthFooterLink href="/signup">Create one</AuthFooterLink>
        </>
      }
    />
  )
}
