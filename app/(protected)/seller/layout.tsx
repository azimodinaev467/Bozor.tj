import type { ReactNode } from 'react'
import { Guard } from '@/lib/server/guard'

export default function Layout({ children }: { children: ReactNode }) {
  return <Guard role="seller">{children}</Guard>
}
