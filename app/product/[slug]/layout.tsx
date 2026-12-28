import type { ReactNode } from 'react'
import { requireProduct } from '@/lib/server/require'

export default async function Layout({ children, params }: { children: ReactNode; params: Promise<{ slug: string }> }) {
  await requireProduct((await params).slug)
  return children
}
