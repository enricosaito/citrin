"use client"

import * as React from "react"
import { Minus, Plus } from "lucide-react"

import { CategoryPicker } from "@/components/category-picker"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import type { Habit, HabitCategory } from "@/lib/database.types"
import {
  CATEGORY_META,
  draftFromHabit,
  EMPTY_DRAFT,
  KEYSTONE_WEIGHT,
  MAX_NAME_LENGTH,
  MAX_REASON_LENGTH,
  MAX_TARGET_COUNT,
  normalizeDraft,
  validateDraft,
  type HabitDraft,
} from "@/lib/habits"
import { tint } from "@/lib/utils"

/**
 * Create and edit share one form: the fields are identical, and keeping them
 * in one place means the keystone rules can't be enforced on one path only.
 *
 * The caller mounts this on open and unmounts on close, so the draft starts
 * from the right row every time without an effect to resynchronise it.
 */
export function HabitDialog({
  habit,
  keystones,
  onSubmit,
  onClose,
}: {
  /** null creates, a row edits. */
  habit: Habit | null
  /** The current keystone in each category, for the handover notice. */
  keystones: Partial<Record<HabitCategory, Habit>>
  onSubmit: (draft: HabitDraft) => void
  onClose: () => void
}) {
  const [draft, setDraft] = React.useState<HabitDraft>(() =>
    habit ? draftFromHabit(habit) : EMPTY_DRAFT
  )

  const nameId = React.useId()
  const reasonId = React.useId()
  const keystoneId = React.useId()

  const meta = CATEGORY_META[draft.category]
  const error = validateDraft(draft)

  // Promoting into an occupied slot is a handover, not an error — the database
  // demotes the incumbent in the same statement. Say so before it happens.
  const incumbent = keystones[draft.category]
  const handover =
    draft.isKeystone && incumbent && incumbent.id !== habit?.id
      ? incumbent
      : null

  function set<K extends keyof HabitDraft>(key: K, value: HabitDraft[K]) {
    setDraft((previous) => ({ ...previous, [key]: value }))
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (error) return

    onSubmit(normalizeDraft(draft))
    onClose()
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{habit ? "Edit habit" : "New habit"}</DialogTitle>
          <DialogDescription>
            {habit
              ? "Change what this habit is, or what it's for."
              : "Name it, place it, and say why it earns a place."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Field label="Name" htmlFor={nameId}>
            <Input
              id={nameId}
              autoFocus
              value={draft.name}
              onChange={(event) => set("name", event.target.value)}
              placeholder="Morning lift"
              autoComplete="off"
              maxLength={MAX_NAME_LENGTH}
              className="h-10 rounded-lg px-3"
            />
          </Field>

          <Field label="Category">
            <CategoryPicker
              value={draft.category}
              onChange={(category) => set("category", category)}
            />
          </Field>

          <Field label="Daily target">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label="Decrease daily target"
                disabled={draft.targetCount <= 1}
                onClick={() => set("targetCount", draft.targetCount - 1)}
              >
                <Minus />
              </Button>

              <span className="w-12 text-center font-mono text-sm tabular-nums">
                {draft.targetCount}
                <span className="text-muted-foreground">×</span>
              </span>

              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label="Increase daily target"
                disabled={draft.targetCount >= MAX_TARGET_COUNT}
                onClick={() => set("targetCount", draft.targetCount + 1)}
              >
                <Plus />
              </Button>

              <span className="text-[0.75rem] text-muted-foreground">
                a day counts as done
              </span>
            </div>
          </Field>

          <div
            className="flex items-start gap-3 rounded-lg border border-border p-3 transition-colors"
            style={
              draft.isKeystone
                ? {
                    borderColor: tint(meta.color, 45),
                    backgroundColor: tint(meta.color, 6),
                  }
                : undefined
            }
          >
            <Switch
              id={keystoneId}
              checked={draft.isKeystone}
              onCheckedChange={(checked) => set("isKeystone", checked)}
            />

            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor={keystoneId} className="text-sm">
                Keystone habit
              </Label>
              <p className="text-[0.75rem] leading-relaxed text-muted-foreground">
                The one {meta.label} habit that carries the rest. Worth{" "}
                {KEYSTONE_WEIGHT}× in your score, and it has to state its
                reason.
              </p>
              {handover ? (
                <p className="text-[0.75rem] leading-relaxed text-muted-foreground">
                  <span className="text-foreground">{incumbent?.name}</span>{" "}
                  holds the {meta.label} slot today. Saving hands it over.
                </p>
              ) : null}
            </div>
          </div>

          <Field
            label="Reason"
            htmlFor={reasonId}
            hint={
              draft.isKeystone
                ? "Required. A keystone you can't justify isn't one."
                : "Optional — but the habits that survive are the ones with a reason."
            }
          >
            <Textarea
              id={reasonId}
              value={draft.reason}
              onChange={(event) => set("reason", event.target.value)}
              placeholder="Reach 10% body fat and hold my energy through the afternoon"
              maxLength={MAX_REASON_LENGTH}
              rows={3}
              className="resize-none rounded-lg"
            />
          </Field>

          {error ? (
            <p role="status" className="text-xs text-muted-foreground">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={Boolean(error)}>
              {habit ? "Save" : "Create habit"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string
  htmlFor?: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label
        htmlFor={htmlFor}
        className="font-mono text-[0.6rem] tracking-[0.2em] text-muted-foreground uppercase"
      >
        {label}
      </Label>
      {children}
      {hint ? (
        <p className="text-[0.7rem] leading-relaxed text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
