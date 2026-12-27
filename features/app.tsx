'use client'

import { StoreProvider, useStore } from '@/features/demo/store'
import { Panel } from '@/features/panel/panel'
import { Shop } from '@/features/shop/shop'

function Screen() {
  const { panel } = useStore()
  return panel ? <Panel /> : <Shop />
}

interface AppProps {
  initialPath?: string
  initialPage?: string
  initialSection?: string
}

export function App({ initialPath = '/', initialPage = 'Главная', initialSection = 'Обзор' }: AppProps) {
  return (
    <StoreProvider path={initialPath} initialPage={initialPage} initialSection={initialSection}>
      <Screen />
    </StoreProvider>
  )
}
