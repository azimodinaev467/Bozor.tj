import { ListSkeleton } from '@/components/skeleton'

export default function Loading() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-xl bg-canvas p-4 sm:py-8">
      <ListSkeleton />
    </main>
  )
}
