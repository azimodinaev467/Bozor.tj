import type { ReactNode } from 'react'
import { requireShop } from '@/lib/server/require'

export default async function Layout({ children, params }: { children: ReactNode; params: Promise<{ slug: string }> }) {
  await requireShop((await params).slug)
  return children
}
