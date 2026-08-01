import { Wordmark } from "@/components/brand"

export default function Loading() {
  return (
    <main className="min-h-svh bg-background">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-10 px-6 py-16 sm:py-24">
        <div className="border-b border-border pb-6">
          <Wordmark />
        </div>

        <div className="flex animate-pulse flex-col gap-10 opacity-40">
          <div className="h-10 rounded-lg bg-card" />
          <div className="h-40 rounded-xl bg-card" />
        </div>
      </div>
    </main>
  )
}
