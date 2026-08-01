import { Wordmark } from "@/components/brand"
import { Card } from "@/components/ui/card"

export default function AuthLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-6 py-16">
      <div className="flex w-full max-w-sm flex-col gap-8">
        <Wordmark centered />
        <Card className="px-6 py-7">{children}</Card>
      </div>
    </main>
  )
}
