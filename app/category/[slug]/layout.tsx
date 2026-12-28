import type { ReactNode } from 'react'
import { requireCategory } from '@/lib/server/require'

export default async function Layout({ children, params }: { children: ReactNode; params: Promise<{ slug: string }> }) {
  await requireCategory((await params).slug)
  return children
}
