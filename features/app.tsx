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
  initialProduct?: number
  initialCategory?: string
  initialSearch?: string
}

export function App({ initialPath = '/', initialPage = 'Главная', initialSection = 'Обзор', ...restore }: AppProps) {
  return (
    <StoreProvider path={initialPath} initialPage={initialPage} initialSection={initialSection} {...restore}>
      <Screen />
    </StoreProvider>
  )
}
