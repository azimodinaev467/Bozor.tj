import type { ReactNode } from 'react'
import { PageWaiting } from './busy'

const block = 'animate-pulse rounded-3xl bg-soft'
const blocks = (count: number, className: string) =>
  Array.from({ length: count }, (_, i) => <div key={i} className={`${block} ${className}`} />)

function Skeleton({ className, children }: { className: string; children: ReactNode }) {
  return (
    <div role="status" aria-label="Загрузка" data-skeleton className={`appear-late ${className}`}>
      <PageWaiting />
      {children}
    </div>
  )
}

export const GridSkeleton = () => (
  <Skeleton className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">{blocks(8, 'aspect-[0.7]')}</Skeleton>
)

export const ListSkeleton = () => <Skeleton className="grid gap-3">{blocks(3, 'h-32')}</Skeleton>

export const ProductSkeleton = () => (
  <Skeleton className="grid gap-5 md:grid-cols-2">
    <div className={`${block} aspect-square`} />
    <div className={`${block} h-80`} />
  </Skeleton>
)

export const HomeSkeleton = () => (
  <Skeleton className="grid grid-cols-3 gap-x-2.5 gap-y-4 sm:gap-x-5 md:grid-cols-6">{blocks(6, 'aspect-square')}</Skeleton>
)
