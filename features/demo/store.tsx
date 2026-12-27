'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { date } from '@/lib/format'
import { ordersSeed, reportsSeed, storesSeed, SUB_PRICE } from '@/features/demo/seed'

// Состояние кабинетов. Демонстрационные разделы админки заменяются данными API на этапе 9.
function useStoreValue(initialSection: string) {
  const [section, setSection] = useState(initialSection)
  const [drawer, setDrawer] = useState(false)
  const [stores, setStores] = useState(storesSeed)
  const [reports, setReports] = useState(reportsSeed)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(''), 3000)
    return () => clearTimeout(id)
  }, [notice])
  const panelGo = (next: string) => {
    setSection(next)
    setDrawer(false)
    window.scrollTo(0, 0)
  }
  return {
    section,
    drawer,
    setDrawer,
    panelGo,
    orders: ordersSeed,
    stores,
    setStores,
    reports,
    setReports,
    notice,
    setNotice,
    payments: [{ day: date(-14), sum: SUB_PRICE }],
  }
}

const StoreContext = createContext<ReturnType<typeof useStoreValue> | null>(null)

export function StoreProvider({ children, initialSection }: { children: ReactNode; initialSection: string }) {
  return <StoreContext.Provider value={useStoreValue(initialSection)}>{children}</StoreContext.Provider>
}

export function useStore() {
  const store = useContext(StoreContext)
  if (!store) throw new Error('useStore вызван вне StoreProvider')
  return store
}
