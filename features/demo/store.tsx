'use client'

import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, createContext, useContext } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { date } from '@/lib/format'
import { meQuery } from '@/features/auth/api'
import { initialProducts, type Product } from '@/features/catalog/data'
import { ordersSeed, storesSeed, reportsSeed, SUB_PRICE } from '@/features/demo/seed'

// Эти разделы открываются только после входа. У каждого есть своя закрытая страница.
const CLOSED_PAGES: Record<string, string> = { Корзина: '/cart', Избранное: '/favorites', Чаты: '/chats', Профиль: '/profile' }

interface StoreOptions {
  path: string
  initialPage: string
  initialSection: string
  initialProduct?: number
  initialCategory?: string
  initialSearch?: string
}

function useStoreValue({ path, initialPage, initialSection, initialProduct, initialCategory, initialSearch }: StoreOptions) {
  const client = useQueryClient()
  const panel = path.startsWith('/admin') ? 'Администратор' : path.startsWith('/seller') ? 'Продавец' : ''
  const [page, setPage] = useState(initialPage),
    [section, setSection] = useState(initialSection),
    [drawer, setDrawer] = useState(false)
  const [products, setProducts] = useState(initialProducts),
    [favorites, setFavorites] = useState<number[]>([]),
    [cart, setCart] = useState<Record<number, number>>({})
  const [orders, setOrders] = useState(ordersSeed),
    [myOrders, setMyOrders] = useState<number[]>([]),
    [stores, setStores] = useState(storesSeed),
    [reports, setReports] = useState(reportsSeed)
  const [selected, setSelected] = useState(initialProduct ?? 1),
    [zoom, setZoom] = useState(false),
    [tab, setTab] = useState('Хиты'),
    [query, setQuery] = useState(initialSearch ?? ''),
    [search, setSearch] = useState(initialSearch ?? '')
  const [category, setCategory] = useState(initialCategory ?? ''),
    [price, setPrice] = useState(''),
    [brand, setBrand] = useState(''),
    [rating, setRating] = useState(false),
    [sort, setSort] = useState('Популярные')
  const [modal, setModal] = useState(''),
    [notice, setNotice] = useState('')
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
  // Адрес того, что сейчас на экране: сюда вернёмся после входа.
  const here = () => {
    if (page === 'Товар') return `/?product=${selected}`
    if (page === 'Каталог') return `/?${new URLSearchParams({ view: 'catalog', category, q: search })}`
    return CLOSED_PAGES[page] ?? '/'
  }
  // Это только удобство: настоящая проверка — на сервере, в страницах и API.
  const requireLogin = async (next: string) => {
    const user = await client.fetchQuery(meQuery).catch(() => null)
    if (!user) window.location.assign(`/login?next=${encodeURIComponent(next)}`)
    return Boolean(user)
  }
  const show = (next: string) => {
    setPage(next)
    window.scrollTo(0, 0)
  }
  const go = async (next: string) => {
    const closed = CLOSED_PAGES[next]
    if (!closed || (await requireLogin(closed))) show(next)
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
    show('Каталог')
  }
  const add = async (id: number, delta = 1) => {
    if (!(await requireLogin(here()))) return false
    setCart((prev) => ({ ...prev, [id]: Math.max(0, (prev[id] || 0) + delta) }))
    return true
  }
  const love = async (id: number) => {
    if (await requireLogin(here())) setFavorites((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }
  const open = (id: number) => {
    setSelected(id)
    setZoom(false)
    show('Товар')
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

  return {
    panel,
    page,
    setPage,
    section,
    setSection,
    drawer,
    setDrawer,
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
    requireLogin,
    here,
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
  }
}

const StoreContext = createContext<ReturnType<typeof useStoreValue> | null>(null)

export function StoreProvider({ children, ...options }: StoreOptions & { children: ReactNode }) {
  const value = useStoreValue(options)
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore() {
  const store = useContext(StoreContext)
  if (!store) throw new Error('useStore вызван вне StoreProvider')
  return store
}
