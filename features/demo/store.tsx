'use client'

import { useEffect, useState, createContext, useContext } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { date } from '@/lib/format'
import { initialProducts, type Product } from '@/features/catalog/data'
import { ordersSeed, storesSeed, reportsSeed, SUB_PRICE } from '@/features/demo/seed'

function useStoreValue() {
  const [path, setPath] = useState('/')
  const panel = path.startsWith('/admin') ? 'Администратор' : path.startsWith('/seller') ? 'Продавец' : ''
  const navigate = (to: string) => {
    window.history.pushState({}, '', to)
    setPath(to)
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    const f = () => setPath(window.location.pathname)
    f()
    window.addEventListener('popstate', f)
    return () => window.removeEventListener('popstate', f)
  }, [])

  const [page, setPage] = useState('Главная'),
    [section, setSection] = useState('Обзор'),
    [drawer, setDrawer] = useState(false)
  const [authed, setAuthed] = useState<Record<string, boolean>>({})
  const [products, setProducts] = useState(initialProducts),
    [favorites, setFavorites] = useState<number[]>([]),
    [cart, setCart] = useState<Record<number, number>>({})
  const [orders, setOrders] = useState(ordersSeed),
    [myOrders, setMyOrders] = useState<number[]>([]),
    [stores, setStores] = useState(storesSeed),
    [reports, setReports] = useState(reportsSeed)
  const [selected, setSelected] = useState(1),
    [zoom, setZoom] = useState(false),
    [tab, setTab] = useState('Хиты'),
    [query, setQuery] = useState(''),
    [search, setSearch] = useState('')
  const [category, setCategory] = useState(''),
    [price, setPrice] = useState(''),
    [brand, setBrand] = useState(''),
    [rating, setRating] = useState(false),
    [sort, setSort] = useState('Популярные')
  const [modal, setModal] = useState(''),
    [notice, setNotice] = useState(''),
    [name, setName] = useState('')
  const [payments, setPayments] = useState([{ day: date(-14), sum: SUB_PRICE }]),
    [reminders, setReminders] = useState<string[]>([])
  const [activeShop, setActiveShop] = useState('Sound Lab'),
    [draft, setDraft] = useState('')
  const [messages, setMessages] = useState<Record<string, { body: string; mine: boolean }[]>>({
    'Sound Lab': [{ body: 'Здравствуйте! Подскажем всё о наших товарах. Чем можем помочь?', mine: false }],
    'Urban Store': [{ body: 'Добрый день! Есть вопросы о размере или доставке? Напишите нам.', mine: false }],
  })
  const [profileTab, setProfileTab] = useState('Заказы')
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(''), 3000)
    return () => clearTimeout(id)
  }, [notice])

  const current = products.find((p) => p.id === selected) || products[0]
  const count = Object.values(cart).reduce((a, b) => a + b, 0)
  const total = products.reduce((s, p) => s + p.price * (cart[p.id] || 0), 0)
  const delivery = total >= 500 ? 0 : 30
  const go = (next: string) => {
    setPage(next)
    window.scrollTo(0, 0)
  }
  const panelGo = (next: string) => {
    setSection(next)
    setDrawer(false)
    window.scrollTo(0, 0)
  }
  const cat = (next = '', collection = '') => {
    setCategory(next)
    setQuery('')
    setSearch('')
    setTab(collection)
    go('Каталог')
  }
  const add = (id: number, delta = 1) => setCart((prev) => ({ ...prev, [id]: Math.max(0, (prev[id] || 0) + delta) }))
  const love = (id: number) => setFavorites((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  const open = (id: number) => {
    setSelected(id)
    setZoom(false)
    go('Товар')
  }
  const visible = products.filter(
    (p) => p.status !== 'Отклонён' && p.status !== 'На модерации' && !stores.some((s) => s.name === p.shop && s.blocked),
  )
  const collection = (p: Product) => (tab === 'Скидки' ? !!p.old : tab === 'Новинки' ? p.badge === 'Новинка' : true)
  const filtered = visible
    .filter(
      (p) =>
        collection(p) &&
        (!category || p.category === category) &&
        (!brand || p.brand === brand) &&
        (!price || p.price <= Number(price)) &&
        (!rating || p.rating >= 4.8) &&
        (!search || `${p.name} ${p.brand} ${p.category}`.toLowerCase().includes(search.toLowerCase())),
    )
    .sort((a, b) =>
      sort === 'Сначала дешевле'
        ? a.price - b.price
        : sort === 'Сначала дороже'
          ? b.price - a.price
          : sort === 'По рейтингу'
            ? b.rating - a.rating
            : 0,
    )
  const send = (e: FormEvent, mine: boolean) => {
    e.preventDefault()
    if (!draft.trim()) return
    setMessages((prev) => ({ ...prev, [activeShop]: [...(prev[activeShop] || []), { body: draft.trim(), mine }] }))
    setDraft('')
  }
  const admin = panel === 'Администратор'
  const seller = stores[0]

  return {
    path,
    setPath,
    panel,
    navigate,
    page,
    setPage,
    section,
    setSection,
    drawer,
    setDrawer,
    authed,
    setAuthed,
    products,
    setProducts,
    favorites,
    setFavorites,
    cart,
    setCart,
    orders,
    setOrders,
    myOrders,
    setMyOrders,
    stores,
    setStores,
    reports,
    setReports,
    selected,
    setSelected,
    zoom,
    setZoom,
    tab,
    setTab,
    query,
    setQuery,
    search,
    setSearch,
    category,
    setCategory,
    price,
    setPrice,
    brand,
    setBrand,
    rating,
    setRating,
    sort,
    setSort,
    modal,
    setModal,
    notice,
    setNotice,
    name,
    setName,
    payments,
    setPayments,
    reminders,
    setReminders,
    activeShop,
    setActiveShop,
    draft,
    setDraft,
    messages,
    setMessages,
    profileTab,
    setProfileTab,
    current,
    count,
    total,
    delivery,
    go,
    panelGo,
    cat,
    add,
    love,
    open,
    visible,
    collection,
    filtered,
    send,
    admin,
    seller,
  }
}

const StoreContext = createContext<ReturnType<typeof useStoreValue> | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  return <StoreContext.Provider value={useStoreValue()}>{children}</StoreContext.Provider>
}

export function useStore() {
  const store = useContext(StoreContext)
  if (!store) throw new Error('useStore вызван вне StoreProvider')
  return store
}
