'use client'

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'

const paths: Record<string, string> = {
  bag: 'M5 8h14l2 13H3L5 8Z M8 10V6a4 4 0 0 1 8 0v4', cart: 'M2 3h3l2.5 12h11L21 7H6 M9 20a1 1 0 1 0 0 .01 M17 20a1 1 0 1 0 0 .01',
  search: 'm21 21-4.4-4.4 M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z', grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  heart: 'M20.8 4.6a5.2 5.2 0 0 0-7.4 0L12 6l-1.4-1.4a5.2 5.2 0 0 0-7.4 7.4L12 21l8.8-9a5.2 5.2 0 0 0 0-7.4Z',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z', arrow: 'M3 12h17m-6-6 6 6-6 6',
  truck: 'M1 5h14v12H1z M15 9h4l4 4v4h-8 M7 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm14 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  home: 'm3 10 9-7 9 7v10h-6v-6H9v6H3z', chat: 'M21 11.5a8.4 8.4 0 0 1-9 8.5 10 10 0 0 1-3.5-.6L3 21l1.5-4.5A8 8 0 0 1 3 11.5 8.5 8.5 0 0 1 12 3a8.5 8.5 0 0 1 9 8.5Z M8 11h8',
  star: 'm12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', close: 'm6 6 12 12M18 6 6 18',
  filter: 'M4 7h16M4 17h16 M8 4v6m8 4v6', menu: 'M3 6h18M3 12h18M3 18h18', box: 'm3 7 9-4 9 4v10l-9 4-9-4V7Zm0 0 9 4 9-4m-9 4v10',
  chart: 'M3 3v18h18M7 16l4-5 4 2 5-7', card: 'M2 5h20v14H2zM2 10h20m-16 5h4', shield: 'm12 2 8 4v6c0 5-8 10-8 10S4 17 4 12V6z m-3 10 2 2 4-5',
  bell: 'M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9 M13.7 21a2 2 0 0 1-3.4 0',
  tag: 'M2 4v7l10 10 9-9L11 2H4z M7 7h.01', flame: 'M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 3-7 1 1 2 2 3 1Z',
}
function Icon({ name, size = 22, fill = false }: { name: string; size?: number; fill?: boolean }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d={paths[name] || paths.box} /></svg>
}

const categories = [
  ['Продукты', 'produkty'], ['Одежда', 'odezhda'], ['Техника', 'tehnika'], ['Спорт', 'sport'], ['Еда', 'eda'],
  ['Услуги', 'uslugi'], ['Для дома', 'dom'], ['Развлечения', 'razvlecheniya'], ['Цветы', 'cvety'],
]
type Product = { id: number; name: string; brand: string; category: string; price: number; old?: number; image?: string; rating: number; reviews: number; badge?: string; shop: string; description: string; status?: string }
const initialProducts: Product[] = [
  { id: 1, name: 'Беспроводные наушники Studio Pro', brand: 'Studio', category: 'Техника', price: 699, old: 999, image: 'audio', rating: 4.9, reviews: 128, shop: 'Sound Lab', description: 'Мягкие амбушюры, активное шумоподавление и до 40 часов музыки без подзарядки.' },
  { id: 2, name: 'Кроссовки Urban Classic', brand: 'Urban', category: 'Одежда', price: 549, old: 699, image: 'shoes', rating: 4.8, reviews: 96, shop: 'Urban Store', description: 'Ретро-силуэт, мягкая замша и лёгкая подошва на каждый день.' },
  { id: 3, name: 'Настольная лампа Forma', brand: 'Forma', category: 'Для дома', price: 349, image: 'lamp', rating: 4.9, reviews: 54, badge: 'Новинка', shop: 'Тёплый дом', description: 'Мягкий рассеянный свет и лаконичная форма. Тёплый терракотовый оттенок.' },
  { id: 4, name: 'Городской рюкзак Rolltop', brand: 'Nord', category: 'Спорт', price: 429, old: 499, image: 'bag', rating: 4.7, reviews: 73, shop: 'Urban Store', description: 'Водоотталкивающая ткань, регулируемый объём и карман для ноутбука до 15 дюймов.' },
  { id: 5, name: 'Горный мёд, 500 г', brand: 'Памир', category: 'Продукты', price: 89, rating: 4.8, reviews: 39, badge: 'Новинка', shop: 'Фермерская лавка', description: 'Натуральный мёд с горных лугов Таджикистана. Банка 500 г.' },
  { id: 6, name: 'Букет «Нежность»', brand: 'Гули Сурх', category: 'Цветы', price: 149, old: 199, rating: 4.9, reviews: 61, shop: 'Цветочный дом', description: 'Букет из 15 кустовых роз и зелени. Доставка по Душанбе в день заказа.' },
  { id: 7, name: 'Плов с говядиной, порция', brand: 'Вкусный дом', category: 'Еда', price: 45, rating: 4.7, reviews: 210, badge: 'Новинка', shop: 'Вкусный дом', description: 'Домашний плов с говядиной и морковью. Порция 400 г, готовим в день заказа.' },
  { id: 8, name: 'Классический маникюр', brand: 'Beauty Room', category: 'Услуги', price: 120, old: 150, rating: 4.9, reviews: 87, shop: 'Beauty Room', description: 'Обработка и покрытие гель-лаком. Запись по времени, около 1,5 часа.' },
  { id: 9, name: 'Билет на концерт', brand: 'Навруз Холл', category: 'Развлечения', price: 80, rating: 4.6, reviews: 18, badge: 'Новинка', shop: 'Навруз Холл', description: 'Электронный билет на вечерний концерт. Места по выбору в зале.' },
]
const money = (n: number) => `${n.toLocaleString('ru-RU')} смн`
const date = (days = 0) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toLocaleDateString('ru-RU') }
const off = (p: Product) => (p.old ? Math.round((1 - p.price / p.old) * 100) : 0)
const primary = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-brand px-5 font-bold text-white hover:bg-brand-dark'
const secondary = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-4 font-semibold hover:bg-soft'
const field = 'min-h-11 w-full rounded-2xl border border-line bg-surface px-3 text-ink'
const wrap = 'mx-auto w-full max-w-[1440px] px-4 sm:px-8 xl:px-16'
const surface = 'rounded-3xl border border-line bg-surface shadow-[0_8px_24px_-14px_rgba(125,82,48,.35)]'
const ordersSeed = [
  { id: 1048, who: 'Фарангис Рахимова', item: initialProducts[0].name, sum: 699, day: date(-2), status: 'Доставлен', shop: 'Sound Lab' },
  { id: 1049, who: 'Рустам Саидов', item: initialProducts[0].name, sum: 699, day: date(-1), status: 'Новый', shop: 'Sound Lab' },
  { id: 1050, who: 'Мадина Каримова', item: initialProducts[1].name, sum: 549, day: date(-1), status: 'В пути', shop: 'Urban Store' },
]
const storesSeed = [
  { name: 'Sound Lab', sold: 128, sum: 89400, due: date(16), late: false, blocked: false },
  { name: 'Urban Store', sold: 96, sum: 52800, due: date(9), late: false, blocked: false },
  { name: 'Тёплый дом', sold: 54, sum: 17900, due: date(-4), late: true, blocked: false },
]
const reportsSeed = [
  { label: 'Не совпадает описание товара', target: 'Настольная лампа Forma', status: 'Открыта' },
  { label: 'Задержка доставки', target: 'Заказ №1048', status: 'Открыта' },
]
const buyerNav = [['Главная', 'home'], ['Каталог', 'grid'], ['Избранное', 'heart'], ['Корзина', 'cart'], ['Профиль', 'user']]
const deskNav = [['Главная', 'Главная'], ['Каталог', 'Каталог'], ['Избранное', 'Избранное'], ['Корзина', 'Корзина'], ['Чаты', 'Чаты'], ['Профиль', 'Профиль']]
const panelNav: Record<string, string[][]> = {
  Продавец: [['Обзор', 'home'], ['Товары', 'box'], ['Заказы', 'bag'], ['Чаты', 'chat'], ['Статистика', 'chart'], ['Подписка', 'card']],
  Администратор: [['Обзор', 'home'], ['Продавцы', 'box'], ['Покупатели', 'user'], ['Подписки', 'card'], ['Модерация', 'shield'], ['Заказы', 'bag'], ['Жалобы', 'chat']],
}
const SUB_PRICE = 149

function Photo({ p, zoom = false }: { p: Product; zoom?: boolean }) {
  const [error, setError] = useState(false)
  const cat = categories.find((c) => c[0] === p.category) || categories[0]
  const src = p.image && !error ? `/bazar/${p.image}.webp` : `/bazar/cat-${cat[1]}.webp`
  return <img src={src} onError={() => setError(true)} alt={p.name} className={`h-full w-full object-cover ${zoom ? 'scale-[1.35]' : ''}`} />
}
function Modal({ title, children, close, sheet = false }: { title: string; children: ReactNode; close: () => void; sheet?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current; d?.showModal(); return () => { if (d?.open) d.close() } }, [])
  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); close() }} onClick={(e) => { if (e.target === e.currentTarget) close() }} className={`fixed max-h-[90dvh] w-[min(100%-24px,32rem)] overflow-y-auto rounded-3xl border border-line bg-surface p-5 text-ink backdrop:bg-[#3b2415]/50 ${sheet ? 'inset-x-0 top-auto bottom-0 m-0 mx-auto sm:inset-0 sm:m-auto' : 'inset-0 m-auto'}`}>
      <div className="mb-4 flex items-center justify-between gap-2"><h2 className="text-xl font-bold">{title}</h2><button autoFocus aria-label="Закрыть" onClick={close} className="grid size-11 cursor-pointer place-items-center rounded-xl hover:bg-soft"><Icon name="close" /></button></div>
      {children}
    </dialog>
  )
}
function Chart({ values }: { values: number[] }) {
  const max = Math.max(...values, 1)
  return (
    <div className={`${surface} p-5 sm:p-7`}><h3 className="text-lg font-bold">Динамика за 7 дней</h3><p className="mt-1 text-sm text-muted">Выручка, смн</p>
      <div className="mt-5 grid grid-cols-7 gap-2 sm:gap-5">{values.map((v, i) => <div key={i} className="flex min-w-0 flex-col items-center gap-2"><div className="flex h-36 w-full items-end justify-center border-b border-line"><div role="img" aria-label={`${date(i - 6)}: ${money(v)}`} title={money(v)} className="w-full max-w-14 rounded-t-lg bg-caramel" style={{ height: `${(v / max) * 100}%`, minHeight: 3 }} /></div><span className="text-xs text-muted">{date(i - 6).slice(0, 5)}</span></div>)}</div>
    </div>
  )
}
function DataList({ headers, rows }: { headers: string[]; rows: ReactNode[][] }) {
  const style = { gridTemplateColumns: `repeat(${headers.length}, minmax(0,1fr))` }
  return (
    <div className="grid gap-3 lg:gap-0 lg:overflow-hidden lg:rounded-3xl lg:border lg:border-line lg:bg-surface">
      <div className="hidden gap-4 border-b border-line bg-soft p-4 text-sm font-semibold text-muted lg:grid" style={style}>{headers.map((h) => <div key={h}>{h}</div>)}</div>
      {rows.length ? rows.map((row, i) => (
        <div key={i} className="rounded-2xl border border-line bg-surface p-4 lg:rounded-none lg:border-0 lg:border-b lg:last:border-b-0">
          <div className="grid gap-3 lg:items-center lg:gap-4 lg:[grid-template-columns:var(--cols)]" style={{ ['--cols' as string]: style.gridTemplateColumns }}>
            {row.map((cell, j) => <div key={j} className="flex min-w-0 items-center justify-between gap-3 break-words text-sm lg:block"><span className="text-muted lg:hidden">{headers[j]}</span><div className="min-w-0">{cell}</div></div>)}
          </div>
        </div>
      )) : <p className="p-5 text-muted">Пока нет записей.</p>}
    </div>
  )
}

export default function Page() {
  const [path, setPath] = useState('/')
  const panel = path.startsWith('/admin') ? 'Администратор' : path.startsWith('/seller') ? 'Продавец' : ''
  const navigate = (to: string) => { window.history.pushState({}, '', to); setPath(to); window.scrollTo(0, 0) }
  useEffect(() => { const f = () => setPath(window.location.pathname); f(); window.addEventListener('popstate', f); return () => window.removeEventListener('popstate', f) }, [])

  const [page, setPage] = useState('Главная'), [section, setSection] = useState('Обзор'), [drawer, setDrawer] = useState(false)
  const [authed, setAuthed] = useState<Record<string, boolean>>({})
  const [products, setProducts] = useState(initialProducts), [favorites, setFavorites] = useState<number[]>([]), [cart, setCart] = useState<Record<number, number>>({})
  const [orders, setOrders] = useState(ordersSeed), [myOrders, setMyOrders] = useState<number[]>([]), [stores, setStores] = useState(storesSeed), [reports, setReports] = useState(reportsSeed)
  const [selected, setSelected] = useState(1), [zoom, setZoom] = useState(false), [tab, setTab] = useState('Хиты'), [query, setQuery] = useState(''), [search, setSearch] = useState('')
  const [category, setCategory] = useState(''), [price, setPrice] = useState(''), [brand, setBrand] = useState(''), [rating, setRating] = useState(false), [sort, setSort] = useState('Популярные')
  const [modal, setModal] = useState(''), [notice, setNotice] = useState(''), [name, setName] = useState('')
  const [payments, setPayments] = useState([{ day: date(-14), sum: SUB_PRICE }]), [reminders, setReminders] = useState<string[]>([])
  const [activeShop, setActiveShop] = useState('Sound Lab'), [draft, setDraft] = useState('')
  const [messages, setMessages] = useState<Record<string, { body: string; mine: boolean }[]>>({
    'Sound Lab': [{ body: 'Здравствуйте! Подскажем всё о наших товарах. Чем можем помочь?', mine: false }],
    'Urban Store': [{ body: 'Добрый день! Есть вопросы о размере или доставке? Напишите нам.', mine: false }],
  })
  const [profileTab, setProfileTab] = useState('Заказы')
  useEffect(() => { if (!notice) return; const id = setTimeout(() => setNotice(''), 3000); return () => clearTimeout(id) }, [notice])

  const current = products.find((p) => p.id === selected) || products[0]
  const count = Object.values(cart).reduce((a, b) => a + b, 0)
  const total = products.reduce((s, p) => s + p.price * (cart[p.id] || 0), 0)
  const delivery = total >= 500 ? 0 : 30
  const go = (next: string) => { setPage(next); window.scrollTo(0, 0) }
  const panelGo = (next: string) => { setSection(next); setDrawer(false); window.scrollTo(0, 0) }
  const cat = (next = '', collection = '') => { setCategory(next); setQuery(''); setSearch(''); setTab(collection); go('Каталог') }
  const add = (id: number, delta = 1) => setCart((prev) => ({ ...prev, [id]: Math.max(0, (prev[id] || 0) + delta) }))
  const love = (id: number) => setFavorites((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  const open = (id: number) => { setSelected(id); setZoom(false); go('Товар') }
  const visible = products.filter((p) => p.status !== 'Отклонён' && p.status !== 'На модерации' && !stores.some((s) => s.name === p.shop && s.blocked))
  const collection = (p: Product) => (tab === 'Скидки' ? !!p.old : tab === 'Новинки' ? p.badge === 'Новинка' : true)
  const filtered = visible.filter((p) => collection(p) && (!category || p.category === category) && (!brand || p.brand === brand) && (!price || p.price <= Number(price)) && (!rating || p.rating >= 4.8) && (!search || `${p.name} ${p.brand} ${p.category}`.toLowerCase().includes(search.toLowerCase()))).sort((a, b) => (sort === 'Сначала дешевле' ? a.price - b.price : sort === 'Сначала дороже' ? b.price - a.price : sort === 'По рейтингу' ? b.rating - a.rating : 0))

  const orderTable = (list: typeof orders, editable = false) => (
    <DataList headers={['Заказ', 'Товар', 'Покупатель', 'Дата', 'Сумма', 'Статус']} rows={list.map((o) => [`№ ${o.id}`, o.item, o.who, o.day, money(o.sum),
      editable ? <select aria-label={`Статус заказа ${o.id}`} className={`${field} w-auto max-w-full`} value={o.status} onChange={(e) => setOrders((prev) => prev.map((r) => (r.id === o.id ? { ...r, status: e.target.value } : r)))}>{['Новый', 'В сборке', 'В пути', 'Доставлен', 'Отменён'].map((s) => <option key={s}>{s}</option>)}</select> : <span className="font-semibold text-accent">{o.status}</span>])} />
  )
  const card = (p: Product) => (
    <article key={p.id} className={`${surface} min-w-0 overflow-hidden`}>
      <div className="relative aspect-[1.1] overflow-hidden bg-soft">
        <button onClick={() => open(p.id)} aria-label={`Открыть: ${p.name}`} className="block h-full w-full cursor-pointer motion-safe:transition-transform motion-safe:hover:scale-[1.03]"><Photo p={p} /></button>
        {(p.old || p.badge) && <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-brand px-3 py-1 text-sm font-bold text-white">{p.old ? `−${off(p)}%` : p.badge}</span>}
        <button onClick={() => love(p.id)} aria-label="Избранное" aria-pressed={favorites.includes(p.id)} className="absolute top-2 right-2 grid size-11 cursor-pointer place-items-center rounded-full bg-surface/90 text-accent hover:bg-surface"><Icon name="heart" size={20} fill={favorites.includes(p.id)} /></button>
      </div>
      <div className="p-3 sm:p-4">
        <div className="flex flex-wrap items-baseline gap-x-2"><strong className="text-lg font-extrabold text-price sm:text-xl">{money(p.price)}</strong>{p.old && <del className="text-sm text-muted">{money(p.old)}</del>}</div>
        <button onClick={() => open(p.id)} className="mt-1 min-h-11 w-full cursor-pointer text-left text-sm font-semibold hover:text-accent">{p.name}</button>
        <div className="mt-1 flex items-center justify-between gap-1"><div className="flex items-center gap-1 text-sm text-muted"><span className="text-caramel"><Icon name="star" size={15} fill /></span><b className="text-ink">{String(p.rating).replace('.', ',')}</b><span>({p.reviews})</span></div>
          <button onClick={() => { add(p.id); setNotice('Товар добавлен в корзину') }} aria-label={`В корзину: ${p.name}`} className="grid size-11 cursor-pointer place-items-center rounded-2xl bg-soft text-accent hover:bg-brand hover:text-white"><Icon name="cart" size={20} /></button></div>
      </div>
    </article>
  )
  const cards = (list: Product[]) => list.length ? <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">{list.map(card)}</div> : <div className={`${surface} p-6 text-muted`}>Товаров пока нет.</div>
  const categoryTiles = (
    <div className="grid grid-cols-3 gap-x-2.5 gap-y-4 sm:gap-x-5 sm:gap-y-5 md:grid-cols-5">
      {categories.map(([label, file]) => (
        <button key={label} onClick={() => cat(label)} className="group min-w-0 cursor-pointer text-center">
          <span className="block aspect-square overflow-hidden rounded-2xl border border-line shadow-[0_8px_20px_-12px_rgba(125,82,48,.5)] sm:rounded-[28px]"><img src={`/bazar/cat-${file}.webp`} alt="" className="h-full w-full object-cover motion-safe:transition-transform motion-safe:group-hover:scale-105" /></span>
          <span className="mt-1.5 block text-[13px] font-bold sm:text-base">{label}</span>
        </button>
      ))}
    </div>
  )

  const send = (e: FormEvent, mine: boolean) => { e.preventDefault(); if (!draft.trim()) return; setMessages((prev) => ({ ...prev, [activeShop]: [...(prev[activeShop] || []), { body: draft.trim(), mine }] })); setDraft('') }
  const chatView = (asSeller: boolean) => (
    <div className={`${surface} grid min-h-[420px] overflow-hidden sm:grid-cols-[220px_1fr]`}>
      <div className="border-b border-line p-3 sm:border-r sm:border-b-0"><p className="px-2 py-2 text-sm font-bold">Переписка</p>
        {(asSeller ? ['Sound Lab'] : Object.keys(messages)).map((shop) => <button key={shop} onClick={() => setActiveShop(shop)} aria-pressed={activeShop === shop} className={`flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-xl px-3 text-left text-sm ${activeShop === shop ? 'bg-soft font-bold text-accent' : ''}`}><Icon name="chat" size={18} />{asSeller ? 'Диалог с покупателем' : shop}</button>)}</div>
      <div className="flex min-w-0 flex-col p-4 sm:p-6"><h3 className="border-b border-line pb-3 font-bold">{asSeller ? 'Покупатель' : activeShop}</h3>
        <div aria-live="polite" className="flex flex-1 flex-col gap-3 py-5">{(messages[activeShop] || []).map((m, i) => <p key={i} className={`max-w-[85%] break-words rounded-2xl px-4 py-2 text-sm ${m.mine === !asSeller ? 'self-end bg-brand text-white' : 'self-start bg-soft'}`}>{m.body}</p>)}</div>
        <form onSubmit={(e) => send(e, !asSeller)} className="flex flex-wrap gap-2"><input className={`${field} min-w-36 flex-1`} aria-label="Сообщение" placeholder="Ваше сообщение" value={draft} onChange={(e) => setDraft(e.target.value)} /><button className={primary}>Отправить</button></form></div>
    </div>
  )

  /* ---------- Панели /admin и /seller ---------- */
  const admin = panel === 'Администратор'
  const sales = orders.filter((o) => (admin || o.shop === 'Sound Lab') && o.status !== 'Отменён')
  const seller = stores[0]
  const subIncome = stores.filter((s) => !s.late && !s.blocked).length * SUB_PRICE + payments.reduce((n, p) => n + p.sum, 0)
  const metrics: [string, string | number, string][] = admin
    ? [['Продавцы', stores.filter((s) => !s.blocked).length, 'box'], ['Покупатели', new Set(orders.map((o) => o.who)).size, 'user'], ['Заказы', sales.length, 'bag'], ['Доход от подписок', money(subIncome), 'card']]
    : [['Продажи', sales.filter((o) => o.status === 'Доставлен').length, 'box'], ['Выручка', money(sales.filter((o) => o.status === 'Доставлен').reduce((n, o) => n + o.sum, 0)), 'chart'], ['Активные заказы', sales.filter((o) => o.status !== 'Доставлен').length, 'bag'], ['Товары', products.filter((p) => p.shop === 'Sound Lab').length, 'grid']]
  const adminChart = [310, 450, 380, 520, 410, 490, 460 + payments.filter((p) => p.day === date()).reduce((n, p) => n + p.sum, 0)]
  const panelBody = () => {
    if (section === 'Обзор' || section === 'Статистика') return (
      <div className="space-y-5"><div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{metrics.map(([label, value, icon]) => <div key={label} className={`${surface} min-w-0 p-4 sm:p-5`}><span className="mb-3 grid size-10 place-items-center rounded-2xl bg-soft text-accent"><Icon name={icon} size={20} /></span><div className="text-sm text-muted">{label}</div><strong className="mt-1 block break-words text-xl sm:text-2xl">{value}</strong></div>)}</div>
        <Chart values={admin ? adminChart : Array.from({ length: 7 }, (_, i) => sales.filter((o) => o.day === date(i - 6) && o.status === 'Доставлен').reduce((n, o) => n + o.sum, 0))} />
        {!admin && orderTable(sales)}</div>)
    if (section === 'Товары' || section === 'Модерация') return (
      <div className="space-y-4">{!admin && <button className={primary} onClick={() => setModal('product')}><Icon name="plus" size={18} />Добавить товар</button>}
        <DataList headers={['Товар', 'Магазин', 'Цена', 'Статус', ...(admin ? ['Действия'] : [])]} rows={products.filter((p) => admin || p.shop === 'Sound Lab').map((p) => [p.name, p.shop, money(p.price), p.status || 'Опубликован', ...(admin ? [<div className="flex flex-col gap-1"><button className={secondary} disabled={(p.status || 'Опубликован') === 'Опубликован'} onClick={() => setProducts((prev) => prev.map((x) => (x.id === p.id ? { ...x, status: 'Опубликован' } : x)))}>Одобрить</button><button className={secondary} disabled={p.status === 'Отклонён'} onClick={() => setProducts((prev) => prev.map((x) => (x.id === p.id ? { ...x, status: 'Отклонён' } : x)))}>Отклонить</button></div>] : [])])} />
      </div>)
    if (section === 'Заказы') return orderTable(orders.filter((o) => admin || o.shop === 'Sound Lab'), !admin)
    if (section === 'Чаты') return chatView(true)
    if (section === 'Подписка') return (
      <div className="space-y-5"><div className={`${surface} flex flex-wrap items-center justify-between gap-4 p-5`}><div><h3 className="text-lg font-bold">Тариф «Бизнес»</h3><p className="mt-1 text-muted">Оплачена до {seller.due} · {money(SUB_PRICE)} в месяц</p></div><button className={primary} onClick={() => setModal('renew')}>Продлить</button></div>
        <h3 className="text-lg font-bold">История платежей</h3><DataList headers={['Дата', 'Сумма', 'Статус']} rows={payments.map((p) => [p.day, money(p.sum), 'Оплачен'])} /></div>)
    if (section === 'Продавцы' || section === 'Подписки') {
      const subs = section === 'Подписки'
      return <DataList headers={subs ? ['Магазин', 'Подписка', 'Оплачена до', 'Действие'] : ['Магазин', 'Продано', 'Выручка', 'Подписка', 'Оплачена до', 'Действие']}
        rows={stores.map((s) => [s.name, ...(subs ? [] : [s.sold, money(s.sum)]), <b className={s.late ? 'text-danger' : 'text-accent'}>{s.late ? 'Просрочена' : 'Активна'}</b>, <span className={s.late ? 'font-semibold text-danger' : ''}>{s.due}</span>,
          subs ? (s.late ? <button className={secondary} disabled={reminders.includes(s.name)} onClick={() => { setReminders((prev) => [...prev, s.name]); setNotice('Напоминание отмечено в демо') }}>{reminders.includes(s.name) ? 'Отмечено' : 'Напомнить'}</button> : '—')
            : <button className={secondary} onClick={() => setStores((prev) => prev.map((x) => (x.name === s.name ? { ...x, blocked: !x.blocked } : x)))}>{s.blocked ? 'Разблокировать' : 'Заблокировать'}</button>])} />
    }
    if (section === 'Покупатели') return <DataList headers={['Имя', 'Заказы', 'Сумма заказов']} rows={[...new Set(orders.map((o) => o.who))].map((w) => [w, orders.filter((o) => o.who === w).length, money(orders.filter((o) => o.who === w).reduce((n, o) => n + o.sum, 0))])} />
    return <DataList headers={['Жалоба', 'Объект', 'Статус', 'Действие']} rows={reports.map((r, i) => [r.label, r.target, r.status, <button className={secondary} disabled={r.status === 'Решена'} onClick={() => setReports((prev) => prev.map((x, j) => (i === j ? { ...x, status: 'Решена' } : x)))}>Закрыть</button>])} />
  }

  const logo = (onClick: () => void) => <button aria-label="Bozor.tj — главная" onClick={onClick} className="min-h-11 cursor-pointer text-[28px] leading-none font-extrabold tracking-[-0.04em] text-white sm:text-[32px]">Bozor<span className="text-[#f6e0c0]">.tj</span></button>
  const sharedModals = (
    <>
      {notice && <div role="status" className="fixed right-4 bottom-24 z-20 max-w-[calc(100%-2rem)] rounded-2xl bg-brand-dark px-4 py-3 text-sm font-semibold text-white shadow-lg lg:bottom-5">{notice}</div>}
      {modal === 'product' && <Modal title="Добавить товар" close={() => setModal('')}><form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); setProducts((prev) => [...prev, { id: Math.max(...prev.map((p) => p.id)) + 1, name: String(f.get('name')), brand: String(f.get('brand')), price: Number(f.get('price')), category: String(f.get('category')), description: String(f.get('desc')), rating: 0, reviews: 0, shop: 'Sound Lab', status: 'На модерации', badge: 'Новинка' }]); setModal(''); setNotice('Товар отправлен на модерацию') }}>
        {[['name', 'Название'], ['brand', 'Бренд'], ['price', 'Цена, смн']].map(([k, l]) => <label key={k} className="grid gap-1 text-sm font-semibold">{l}<input name={k} className={field} type={k === 'price' ? 'number' : 'text'} min={k === 'price' ? 1 : undefined} required /></label>)}
        <label className="grid gap-1 text-sm font-semibold">Категория<select className={field} name="category">{categories.map((c) => <option key={c[0]}>{c[0]}</option>)}</select></label>
        <label className="grid gap-1 text-sm font-semibold">Описание<textarea name="desc" className={`${field} py-2`} required /></label><button className={primary}>На модерацию</button></form></Modal>}
      {modal === 'renew' && <Modal title="Продлить подписку" close={() => setModal('')}><p className="mb-4 text-sm text-muted">Демонстрационный платёж на {money(SUB_PRICE)}. Деньги не списываются.</p><button className={primary} onClick={() => { const [d, m, y] = seller.due.split('.').map(Number); const next = new Date(Math.max(new Date(y, m - 1, d).getTime(), Date.now())); next.setDate(next.getDate() + 30); setStores((prev) => prev.map((s, i) => (i === 0 ? { ...s, due: next.toLocaleDateString('ru-RU'), late: false } : s))); setPayments((prev) => [{ day: date(), sum: SUB_PRICE }, ...prev]); setModal(''); setNotice('Подписка продлена в демо') }}>Подтвердить продление</button></Modal>}
    </>
  )

  if (panel) {
    if (!authed[panel]) return (
      <div className="grid min-h-screen place-items-center bg-canvas p-4">
        <form onSubmit={(e) => { e.preventDefault(); setAuthed((a) => ({ ...a, [panel]: true })); setSection('Обзор') }} className={`${surface} grid w-full max-w-md gap-4 p-6 sm:p-8`}>
          <div className="text-3xl font-extrabold tracking-tight text-accent">Bozor<span className="text-caramel">.tj</span></div>
          <h1 className="text-2xl font-extrabold">{admin ? 'Вход для администратора' : 'Вход для продавца'}</h1>
          <p className="text-sm text-muted">Демо-вход: подойдут любые данные, реальная проверка не выполняется.</p>
          <label className="grid gap-1 text-sm font-semibold">Электронная почта<input type="email" className={field} defaultValue={admin ? 'admin@bozor.tj' : 'shop@bozor.tj'} required /></label>
          <label className="grid gap-1 text-sm font-semibold">Пароль<input type="password" className={field} minLength={4} defaultValue="demo1234" required /></label>
          <button className={primary}>Войти</button>
          <button type="button" className={secondary} onClick={() => navigate('/')}>На сайт</button>
        </form>
      </div>
    )
    return (
      <div className="min-h-screen bg-canvas text-ink">
        <header className="bg-[linear-gradient(135deg,#c48b58,#b08057_60%,#9e7b4f)] text-white"><div className={`${wrap} flex min-h-16 items-center justify-between gap-3 py-2`}>{logo(() => panelGo('Обзор'))}<div className="flex items-center gap-2"><span className="hidden text-sm font-semibold sm:inline">{admin ? 'Администратор' : 'Продавец · Sound Lab'}</span><button onClick={() => navigate('/')} className="min-h-11 cursor-pointer rounded-2xl bg-white/20 px-4 text-sm font-semibold hover:bg-white/30">На сайт</button><button onClick={() => setAuthed((a) => ({ ...a, [panel]: false }))} className="min-h-11 cursor-pointer rounded-2xl bg-white/20 px-4 text-sm font-semibold hover:bg-white/30">Выйти</button></div></div></header>
        <main className={`${wrap} grid gap-5 py-6 lg:grid-cols-[230px_minmax(0,1fr)] lg:py-9`}>
          <aside className={`${surface} h-fit p-2 lg:p-3`}><button className={`${secondary} w-full justify-start lg:hidden`} aria-expanded={drawer} onClick={() => setDrawer(!drawer)}><Icon name="menu" /> Меню панели</button>
            <nav aria-label="Разделы панели" className={`${drawer ? 'grid' : 'hidden'} gap-1 pt-2 lg:grid lg:pt-0`}>{panelNav[panel].map(([label, icon]) => <button key={label} aria-current={section === label ? 'page' : undefined} onClick={() => { if (label === 'Чаты') setActiveShop('Sound Lab'); panelGo(label) }} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl px-3 text-left text-sm font-semibold ${section === label ? 'bg-soft text-accent' : 'hover:bg-soft'}`}><Icon name={icon} size={19} />{label}</button>)}</nav></aside>
          <div className="min-w-0"><div className="mb-5"><p className="text-sm font-semibold text-accent">{admin ? 'Панель администратора' : 'Кабинет продавца · Sound Lab'}</p><h1 className="mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">{section}</h1></div>{panelBody()}</div>
        </main>
        {sharedModals}
      </div>
    )
  }

  /* ---------- Покупатель ---------- */
  const tabs = ['Хиты', 'Новинки', 'Скидки']
  const pageTitle = 'text-3xl font-extrabold tracking-tight sm:text-4xl'
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <a href="#content" className="sr-only focus:not-sr-only">К содержанию</a>
      <header className={`relative isolate overflow-hidden rounded-b-[28px] bg-gradient-to-b from-[#c48b58] to-[#b08057] text-white lg:hidden ${page === 'Главная' ? 'h-[300px]' : ''}`}>
        <svg className="absolute inset-0 -z-10 h-full w-full" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g1" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stopColor="#d4a574"/><stop offset="100%" stopColor="#b89968"/></linearGradient></defs><path fill="url(#g1)" d="M0,80 Q100,40 200,80 T400,80 L400,120 Q300,160 200,140 T0,120 Z"/><path fill="#c48b58" opacity="0.6" d="M0,140 Q100,100 200,140 T400,140 L400,180 Q300,220 200,200 T0,180 Z"/><path fill="#b08057" opacity="0.4" d="M0,200 Q100,160 200,200 T400,200 L400,300 L0,300 Z"/></svg>
        <div className={`grid gap-3 px-4 pt-4 ${page === 'Главная' ? '' : 'pb-5'}`}>
          <div className="flex items-center justify-between"><button aria-label="Bozor.tj — главная" onClick={() => go('Главная')} className="min-h-11 cursor-pointer text-[22px] leading-none font-extrabold tracking-[-0.04em]">Bozor<span className="text-[#f6e0c0]">.tj</span></button><button aria-label="Уведомления" onClick={() => setNotice('Новых уведомлений нет')} className="grid size-11 cursor-pointer place-items-center rounded-full hover:bg-white/20"><Icon name="bell" size={24} /></button></div>
          <form role="search" onSubmit={(e) => { e.preventDefault(); setSearch(query.trim()); setCategory(''); setTab(''); go('Каталог') }} className="flex h-11 items-center gap-2 rounded-full bg-[#fbeedc] pr-4 pl-1 text-ink"><button aria-label="Найти" className="grid size-11 shrink-0 cursor-pointer place-items-center text-accent"><Icon name="search" size={20} /></button><input aria-label="Поиск товаров" className="h-full min-w-0 flex-1 bg-transparent text-sm placeholder:text-muted" placeholder="Найти товар..." value={query} onChange={(e) => setQuery(e.target.value)} /></form>
          {page === 'Главная' && (
            <>
              <div className="mt-3 justify-self-start drop-shadow-[0_2px_6px_rgba(59,36,21,.45)]">
                <h1 className="text-[26px] leading-[1.15] font-bold">Больше<br />возможностей</h1>
                <p className="mt-2 text-[13px] font-medium">Покупай с комфортом</p>
                <button onClick={() => cat()} aria-label="Перейти в каталог" className="mt-3 grid size-9 cursor-pointer place-items-center rounded-full bg-[#fbeedc] text-accent"><Icon name="arrow" size={18} /></button>
              </div>
              <svg className="pointer-events-none absolute right-4 bottom-4 h-[140px] w-auto drop-shadow-[0_10px_10px_rgba(59,36,21,.35)]" viewBox="0 0 120 140" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="b1" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stopColor="#f5e6d3"/><stop offset="100%" stopColor="#e8d4b8"/></linearGradient><linearGradient id="h1" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stopColor="#d4a76a"/><stop offset="50%" stopColor="#e8c084"/><stop offset="100%" stopColor="#d4a76a"/></linearGradient></defs><path fill="url(#b1)" d="M20,50 L25,20 Q60,10 95,20 L100,50 L100,120 Q100,130 90,130 L30,130 Q20,130 20,120 Z" stroke="#e8d4b8" strokeWidth="1"/><circle fill="#d4a76a" cx="35" cy="140" r="8"/><circle fill="#d4a76a" cx="85" cy="140" r="8"/><path fill="none" stroke="#c48b58" strokeWidth="8" d="M35,25 Q35,5 55,5 Q60,5 60,15" strokeLinecap="round"/><path fill="none" stroke="#c48b58" strokeWidth="8" d="M85,25 Q85,5 65,5 Q60,5 60,15" strokeLinecap="round"/><path fill="#c48b58" d="M50,70 Q60,60 70,70 L65,90 Q60,95 55,90 Z"/></svg>
            </>
          )}
        </div>
      </header>
      <header className="hidden bg-[linear-gradient(135deg,#c48b58_0%,#b08057_55%,#9e7b4f_100%)] text-white lg:block">
        <div className={`${wrap} flex flex-wrap items-center gap-x-4 gap-y-2 pt-4 pb-5 lg:flex-nowrap lg:gap-x-8 lg:py-4`}>
          {logo(() => go('Главная'))}
          <nav aria-label="Основное меню" className="hidden items-center gap-1 lg:flex">{deskNav.map(([label, target]) => <button key={label} aria-current={page === target ? 'page' : undefined} onClick={() => (target === 'Каталог' ? cat() : go(target))} className={`relative min-h-11 cursor-pointer rounded-2xl px-3 text-sm font-semibold hover:bg-white/20 ${page === target ? 'bg-white/25' : ''}`}>{label}{target === 'Корзина' && count > 0 && <span className="ml-1.5 rounded-full bg-white px-1.5 text-xs font-bold text-accent">{count}</span>}</button>)}</nav>
          <form role="search" onSubmit={(e) => { e.preventDefault(); setSearch(query.trim()); setCategory(''); setTab(''); go('Каталог') }} className="order-3 flex h-12 w-full min-w-0 items-center gap-2 rounded-full bg-[#fbeedc] px-4 text-ink lg:order-none lg:max-w-xl lg:flex-1"><button aria-label="Найти" className="grid size-11 shrink-0 cursor-pointer place-items-center text-accent"><Icon name="search" size={20} /></button><input aria-label="Поиск товаров" className="h-full min-w-0 flex-1 bg-transparent text-sm placeholder:text-muted" placeholder="Найти товар..." value={query} onChange={(e) => setQuery(e.target.value)} /></form>
          <div className="ml-auto flex items-center gap-1 lg:ml-0">
            <button aria-label="Избранное" onClick={() => go('Избранное')} className="relative grid size-11 cursor-pointer place-items-center rounded-full hover:bg-white/20"><Icon name="heart" size={25} />{favorites.length > 0 && <span className="absolute top-0 right-0 min-w-5 rounded-full bg-white px-1 text-center text-xs font-bold text-accent">{favorites.length}</span>}</button>
            <button aria-label="Корзина" onClick={() => go('Корзина')} className="relative grid size-11 cursor-pointer place-items-center rounded-full hover:bg-white/20"><Icon name="cart" size={25} />{count > 0 && <span className="absolute top-0 right-0 min-w-5 rounded-full bg-white px-1 text-center text-xs font-bold text-accent">{count}</span>}</button>
            <button aria-label="Профиль" onClick={() => { setProfileTab('Заказы'); go('Профиль') }} className="grid size-11 cursor-pointer place-items-center rounded-full hover:bg-white/20"><Icon name="user" size={25} /></button>
          </div>
        </div>
      </header>

      <main id="content" className={`${wrap} pt-5 pb-20 ${page === 'Главная' ? 'lg:pt-8' : 'sm:pt-8'} lg:pb-14`}>
        {page === 'Главная' && <>
          <section aria-label="Акция" className="relative isolate hidden overflow-hidden rounded-[28px] bg-tan text-white lg:block">
            <img src="/bazar/banner1.webp" alt="" className="absolute inset-0 -z-10 h-full w-full object-cover object-[80%_50%]" />
            <div className="flex min-h-[220px] flex-col items-start justify-center px-6 py-7 sm:min-h-[320px] sm:px-12 lg:min-h-[380px] lg:px-16">
              <h1 className="max-w-[10ch] text-[clamp(2rem,5vw,4.2rem)] leading-[1.02] font-extrabold tracking-[-0.03em] drop-shadow-sm sm:max-w-[14ch]">Больше возможностей</h1>
              <p className="mt-2 text-base font-medium sm:mt-4 sm:text-xl">Покупай с комфортом</p>
              <button onClick={() => cat()} aria-label="Перейти в каталог" className="mt-4 grid size-12 cursor-pointer place-items-center rounded-full bg-[#fbeedc] text-accent hover:bg-white sm:mt-6"><Icon name="arrow" /></button>
            </div>
          </section>
          <section className="lg:mt-10"><div className="mb-4 flex items-center justify-between gap-2"><h2 className="text-lg font-extrabold tracking-tight sm:text-3xl">Категории</h2><button onClick={() => cat()} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-price">Все категории <Icon name="arrow" size={17} /></button></div>{categoryTiles}</section>
          <section aria-label="Выгодные покупки" className="relative isolate mt-8 overflow-hidden rounded-[28px] bg-[#f0c9a0] sm:mt-10">
            <img src="/bazar/banner2.webp" alt="" className="absolute inset-0 -z-10 h-full w-full object-cover object-[85%_50%]" />
            <div className="flex min-h-[190px] flex-col items-start justify-center px-6 py-6 sm:min-h-[240px] sm:px-12"><span className="inline-flex items-center gap-1.5 rounded-full bg-brand px-3 py-1.5 text-sm font-bold text-white"><Icon name="flame" size={15} />Суперцена</span><h2 className="mt-3 text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">Выгодные<br />покупки</h2><p className="mt-1 font-medium">Только сегодня</p></div>
            <button onClick={() => cat('', 'Скидки')} aria-label="Смотреть скидки" className="absolute right-5 bottom-5 grid size-12 cursor-pointer place-items-center rounded-full bg-[#fbeedc] text-accent hover:bg-white"><Icon name="arrow" /></button>
          </section>
          <section className="mt-8 sm:mt-10"><div className="mb-3 flex items-center justify-between gap-2"><h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Популярные товары</h2><button onClick={() => cat()} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-price">Все товары <Icon name="arrow" size={17} /></button></div>
            <div className="mb-4 flex flex-wrap gap-2" aria-label="Подборки">{tabs.map((t) => <button key={t} onClick={() => setTab(t)} aria-pressed={(tab || 'Хиты') === t} className={`min-h-11 cursor-pointer rounded-full px-5 text-sm font-semibold ${(tab || 'Хиты') === t ? 'bg-brand text-white' : 'border border-line bg-surface hover:bg-soft'}`}>{t}</button>)}</div>{cards(visible.filter(collection).slice(0, 4))}</section>
        </>}

        {page === 'Каталог' && <>
          <h1 className={pageTitle}>{category || tab || 'Каталог'}</h1>{search && <p className="mt-2 text-muted">Поиск: «{search}»</p>}
          {!category && !search && !tab && <div className="mt-5">{categoryTiles}</div>}
          <div className="my-5 flex flex-wrap items-center gap-3"><button className={secondary} onClick={() => setModal('filter')}><Icon name="filter" size={19} />Фильтры</button><select className={`${field} w-auto max-w-full`} aria-label="Сортировка" value={sort} onChange={(e) => setSort(e.target.value)}>{['Популярные', 'Сначала дешевле', 'Сначала дороже', 'По рейтингу'].map((s) => <option key={s}>{s}</option>)}</select><span className="text-sm text-muted">Найдено: {filtered.length}</span>{(category || tab || price || brand || rating || search) && <button className={secondary} onClick={() => { cat(); setPrice(''); setBrand(''); setRating(false) }}>Сбросить</button>}</div>
          {cards(filtered)}
        </>}

        {page === 'Избранное' && <><h1 className={`${pageTitle} mb-5`}>Избранное</h1>{favorites.length ? cards(products.filter((p) => favorites.includes(p.id))) : <div className={`${surface} p-6`}><p className="mb-4 text-muted">Нажмите на сердечко у товара, чтобы сохранить его здесь.</p><button className={primary} onClick={() => cat()}>Перейти в каталог</button></div>}</>}

        {page === 'Товар' && <>
          <button className={`${secondary} mb-5`} onClick={() => go('Каталог')}>← К каталогу</button>
          <div className="grid gap-5 md:grid-cols-2">
            <div><div className={`${surface} aspect-square overflow-hidden`}><Photo key={current.id} p={current} zoom={zoom} /></div><div className="mt-3 flex gap-2"><button className={secondary} aria-pressed={!zoom} onClick={() => setZoom(false)}>Общий вид</button><button className={secondary} aria-pressed={zoom} onClick={() => setZoom(true)}>Крупный план</button></div></div>
            <div className={`${surface} h-fit p-5 sm:p-7`}><p className="text-sm font-semibold text-accent">{current.shop}</p><h1 className="mt-2 text-3xl font-extrabold tracking-tight">{current.name}</h1>
              <p className="mt-3 flex items-center gap-2 text-sm text-muted"><span className="text-caramel"><Icon name="star" size={18} fill /></span>{String(current.rating).replace('.', ',')} · Оценок: {current.reviews}</p>
              <p className="mt-4 text-3xl font-extrabold text-price">{money(current.price)} {current.old && <del className="text-base font-medium text-muted">{money(current.old)}</del>}</p><p className="my-4 text-muted">{current.description}</p>
              <div className="flex flex-wrap gap-2"><button className={primary} onClick={() => { add(current.id); go('Корзина') }}>Купить</button><button className={secondary} onClick={() => { setActiveShop(current.shop); setMessages((prev) => ({ ...prev, [current.shop]: prev[current.shop] || [] })); go('Чаты') }}><Icon name="chat" size={18} />Написать продавцу</button><button className={secondary} aria-pressed={favorites.includes(current.id)} onClick={() => love(current.id)}><Icon name="heart" size={18} fill={favorites.includes(current.id)} />{favorites.includes(current.id) ? 'В избранном' : 'В избранное'}</button></div>
              <h2 className="mt-6 text-lg font-bold">Характеристики</h2><p className="mt-2 text-muted">Бренд: {current.brand} · Категория: {current.category} · Продавец: {current.shop}</p>
              <h2 className="mt-6 text-lg font-bold">Отзывы</h2>{current.reviews ? <p className="mt-2 text-muted">«Товар соответствует описанию, покупкой довольна.» — Фарангис</p> : <p className="mt-2 text-muted">Отзывов пока нет.</p>}</div>
          </div>
        </>}

        {page === 'Корзина' && <><h1 className={`${pageTitle} mb-5`}>Корзина</h1>{count ? (
          <div className="grid gap-4 lg:grid-cols-[1fr_320px]"><div className="space-y-3">{products.filter((p) => cart[p.id] > 0).map((p) => <article key={p.id} className={`${surface} flex flex-wrap items-center gap-3 p-3 sm:p-4`}><div className="size-16 overflow-hidden rounded-2xl"><Photo p={p} /></div><div className="min-w-36 flex-1"><button onClick={() => open(p.id)} className="min-h-11 cursor-pointer text-left font-semibold">{p.name}</button><p className="font-bold text-price">{money(p.price)}</p></div><div className="flex items-center gap-2"><button aria-label={`Уменьшить количество: ${p.name}`} className={`${secondary} px-3`} onClick={() => add(p.id, -1)}><Icon name="minus" size={17} /></button><b>{cart[p.id]}</b><button aria-label={`Увеличить количество: ${p.name}`} className={`${secondary} px-3`} onClick={() => add(p.id)}><Icon name="plus" size={17} /></button></div></article>)}</div>
            <div className={`${surface} h-fit p-5`}><h2 className="text-lg font-bold">Итого</h2><p className="mt-2 text-sm text-muted">Доставка: {delivery ? money(delivery) : 'бесплатно'}</p><p className="my-3 text-2xl font-extrabold text-price">{money(total + delivery)}</p><button className={`${primary} w-full`} onClick={() => setModal('checkout')}>Оформить заказ</button></div></div>
        ) : <div className={`${surface} p-6`}><p className="mb-4 text-muted">Корзина пока пуста.</p><button className={primary} onClick={() => cat()}>Перейти в каталог</button></div>}</>}

        {page === 'Чаты' && <><h1 className={`${pageTitle} mb-5`}>Чаты</h1>{chatView(false)}</>}

        {page === 'Профиль' && <>
          <h1 className={`${pageTitle} mb-5`}>Профиль</h1>
          <div className={`${surface} mb-5 flex flex-wrap items-center gap-3 p-4`}><div className="mr-auto"><strong>{name || 'Гость'}</strong><p className="text-sm text-muted">Демо-профиль · данные до перезагрузки</p></div>{name ? <button className={secondary} onClick={() => setName('')}>Выйти</button> : <><button className={primary} onClick={() => setModal('login')}>Войти</button><button className={secondary} onClick={() => setModal('signup')}>Регистрация</button></>}</div>
          <div className="mb-4 flex flex-wrap gap-2">{['Заказы', 'Избранное', 'Чаты'].map((t) => <button className={`min-h-11 cursor-pointer rounded-full px-5 text-sm font-semibold ${profileTab === t ? 'bg-brand text-white' : 'border border-line bg-surface hover:bg-soft'}`} aria-pressed={profileTab === t} key={t} onClick={() => setProfileTab(t)}>{t}</button>)}</div>
          {profileTab === 'Заказы' ? orderTable(orders.filter((o) => myOrders.includes(o.id))) : profileTab === 'Избранное' ? cards(products.filter((p) => favorites.includes(p.id))) : chatView(false)}
          <p className="mt-6 text-sm text-muted">Продаёте на Bozor.tj? <a href="/seller" onClick={(e) => { e.preventDefault(); navigate('/seller') }} className="font-semibold text-accent underline">Кабинет продавца</a></p>
        </>}
      </main>

      <nav aria-label="Нижнее меню" className="fixed inset-x-0 bottom-0 z-10 grid h-16 grid-cols-5 border-t border-[#EADBC9] bg-white lg:hidden">
        {buyerNav.map(([label, icon]) => <button key={label} aria-current={page === label ? 'page' : undefined} onClick={() => (label === 'Каталог' ? cat() : go(label))} className={`relative flex h-16 cursor-pointer flex-col items-center justify-center gap-1 text-xs ${page === label ? 'font-bold text-[#9E7B4F]' : 'text-muted'}`}><Icon name={icon} size={22} />{label}{label === 'Корзина' && count > 0 && <span className="absolute top-1.5 left-[55%] rounded-full bg-brand px-1.5 text-xs text-white">{count}</span>}</button>)}
      </nav>
      <footer className="hidden border-t border-line py-6 text-center text-sm text-muted lg:block">© Bozor.tj · Маркетплейс Таджикистана</footer>

      {modal === 'filter' && <Modal title="Фильтры каталога" close={() => setModal('')} sheet><div className="grid gap-4"><label className="grid gap-1 text-sm font-semibold">Категория<select className={field} value={category} onChange={(e) => setCategory(e.target.value)}><option value="">Все категории</option>{categories.map((c) => <option key={c[0]}>{c[0]}</option>)}</select></label><label className="grid gap-1 text-sm font-semibold">Цена до, смн<input className={field} type="number" min="0" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Без ограничения" /></label><label className="grid gap-1 text-sm font-semibold">Бренд<select className={field} value={brand} onChange={(e) => setBrand(e.target.value)}><option value="">Все бренды</option>{[...new Set(products.map((p) => p.brand))].map((b) => <option key={b}>{b}</option>)}</select></label><label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={rating} onChange={(e) => setRating(e.target.checked)} /> Рейтинг от 4,8</label><button className={primary} onClick={() => setModal('')}>Показать товары ({filtered.length})</button></div></Modal>}
      {modal === 'checkout' && <Modal title="Оформление заказа" close={() => setModal('')}><form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const base = Math.max(...orders.map((o) => o.id)) + 1; const next = products.filter((p) => cart[p.id] > 0).map((p, i) => ({ id: base + i, who: String(f.get('name')).trim(), item: cart[p.id] > 1 ? `${p.name} × ${cart[p.id]}` : p.name, sum: p.price * cart[p.id], day: date(), status: 'Новый', shop: p.shop })); setOrders((prev) => [...prev, ...next]); setMyOrders((prev) => [...prev, ...next.map((o) => o.id)]); setCart({}); setModal(''); setProfileTab('Заказы'); go('Профиль'); setNotice('Демо-заказ оформлен') }}>
        <p className="text-sm text-muted">Оплата при получении · {delivery ? `доставка ${money(delivery)}` : 'доставка бесплатная'}. Реальная доставка не оформляется.</p>
        <label className="grid gap-1 text-sm font-semibold">Получатель<input name="name" className={field} defaultValue={name} required /></label><label className="grid gap-1 text-sm font-semibold">Телефон<input type="tel" className={field} placeholder="+992" required /></label><label className="grid gap-1 text-sm font-semibold">Адрес доставки<input className={field} required /></label><button className={primary}>Подтвердить · {money(total + delivery)}</button></form></Modal>}
      {(modal === 'login' || modal === 'signup') && <Modal title={modal === 'login' ? 'Вход' : 'Регистрация'} close={() => setModal('')}><form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); setName(String(f.get('name') || f.get('email'))); setModal(''); setNotice('Демо-профиль активен') }}><p className="text-sm text-muted">Это демонстрация без аккаунта. Не вводите реальные данные.</p>{modal === 'signup' && <label className="grid gap-1 text-sm font-semibold">Имя<input className={field} name="name" required /></label>}<label className="grid gap-1 text-sm font-semibold">Электронная почта<input className={field} type="email" name="email" required /></label><label className="grid gap-1 text-sm font-semibold">Демо-пароль<input className={field} type="password" minLength={4} required /></label><button className={primary}>{modal === 'login' ? 'Войти в демо' : 'Создать демо-профиль'}</button></form></Modal>}
      {sharedModals}
    </div>
  )
}
