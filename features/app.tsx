'use client'

import { StoreProvider, useStore } from '@/features/demo/store'
import { Panel } from '@/features/panel/panel'
import { Shop } from '@/features/shop/shop'

function Screen() {
  const { panel } = useStore()
  return panel ? <Panel /> : <Shop />
}

export function App() {
  return (
    <StoreProvider>
      <Screen />
    </StoreProvider>
  )
}
