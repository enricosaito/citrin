import { AppShell } from "@/components/app-shell"

export default function Loading() {
  return (
    <AppShell>
      <div className="flex animate-pulse flex-col gap-8 opacity-40">
        <div className="h-14 border-b border-border" />
        <div className="h-10 max-w-3xl rounded-lg bg-card" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((column) => (
            <div key={column} className="h-56 rounded-xl bg-card" />
          ))}
        </div>
      </div>
    </AppShell>
  )
}
