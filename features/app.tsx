'use client'

import { StoreProvider, useStore } from '@/features/demo/store'
import { Panel } from '@/features/panel/panel'
import { Shop } from '@/features/shop/shop'

function Screen() {
  const { panel } = useStore()
  return panel ? <Panel /> : <Shop />
}

export function App({ initialPath = '/', initialPage = 'Главная' }: { initialPath?: string; initialPage?: string }) {
  return (
    <StoreProvider path={initialPath} initialPage={initialPage}>
      <Screen />
    </StoreProvider>
  )
}
