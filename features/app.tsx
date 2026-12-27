'use client'

import { StoreProvider } from '@/features/demo/store'
import { Panel } from '@/features/panel/panel'

// Кабинеты продавца и админа.
export function App({ panel, initialSection = 'Обзор' }: { panel: 'seller' | 'admin'; initialSection?: string }) {
  return (
    <StoreProvider initialSection={initialSection}>
      <Panel admin={panel === 'admin'} />
    </StoreProvider>
  )
}
