"use client"

import * as React from "react"
import Link from "next/link"

import type { AuthState } from "@/lib/actions/auth"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

type AuthAction = (state: AuthState, formData: FormData) => Promise<AuthState>

export function AuthForm({
  action,
  submitLabel,
  pendingLabel,
  footer,
  passwordAutoComplete = "current-password",
}: {
  action: AuthAction
  submitLabel: string
  pendingLabel: string
  footer: React.ReactNode
  passwordAutoComplete?: "current-password" | "new-password"
}) {
  const [state, formAction, isPending] = React.useActionState<
    AuthState,
    FormData
  >(action, {})

  return (
    <div className="flex flex-col gap-5">
      <form action={formAction} className="flex flex-col gap-3">
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          required
        />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete={passwordAutoComplete}
          placeholder="••••••••"
          required
        />

        {state.error ? <Message tone="error">{state.error}</Message> : null}
        {state.notice ? <Message tone="notice">{state.notice}</Message> : null}

        <Button type="submit" disabled={isPending} className="mt-2 h-10">
          {isPending ? pendingLabel : submitLabel}
        </Button>
      </form>

      <p className="text-center text-xs text-muted-foreground">{footer}</p>
    </div>
  )
}

function Field({
  label,
  name,
  ...props
}: React.ComponentProps<typeof Input> & { label: string; name: string }) {
  const id = React.useId()

  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={id}
        className="font-mono text-[0.65rem] tracking-[0.2em] text-muted-foreground uppercase"
      >
        {label}
      </label>
      <Input
        id={id}
        name={name}
        className="h-10 rounded-lg border-border bg-card/60 px-3.5 transition-colors hover:border-foreground/20 dark:bg-card/60"
        {...props}
      />
    </div>
  )
}

function Message({
  tone,
  children,
}: {
  tone: "error" | "notice"
  children: React.ReactNode
}) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={
        tone === "error"
          ? "text-xs text-destructive"
          : "text-xs text-muted-foreground"
      }
    >
      {children}
    </p>
  )
}

export function AuthFooterLink({
  href,
  children,
}: {
  href: string
  children: React.ReactNode
}) {
  return (
    <Link
      href={href}
      className="text-foreground underline-offset-4 transition-colors hover:text-primary hover:underline"
    >
      {children}
    </Link>
  )
}
