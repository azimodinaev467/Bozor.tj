'use client'

import { Icon } from '@/components/icon'
import { Chart } from '@/components/chart'
import { DataList } from '@/components/data-list'
import { money, date } from '@/lib/format'
import { secondary, surface } from '@/lib/styles'
import { OrderTable } from '@/features/orders/order-table'
import { SUB_PRICE } from '@/features/demo/seed'
import { useStore } from '@/features/demo/store'

export function PanelBody() {
  const { section, products, setProducts, orders, stores, setStores, reports, setReports, setNotice, payments, reminders, setReminders } =
    useStore()
  const sales = orders.filter((o) => o.status !== 'Отменён')
  const subIncome = stores.filter((s) => !s.late && !s.blocked).length * SUB_PRICE + payments.reduce((n, p) => n + p.sum, 0)
  const metrics: [string, string | number, string][] = [
    ['Продавцы', stores.filter((s) => !s.blocked).length, 'box'],
    ['Покупатели', new Set(orders.map((o) => o.who)).size, 'user'],
    ['Заказы', sales.length, 'bag'],
    ['Доход от подписок', money(subIncome), 'card'],
  ]
  const adminChart = [310, 450, 380, 520, 410, 490, 460 + payments.filter((p) => p.day === date()).reduce((n, p) => n + p.sum, 0)]

  if (section === 'Обзор' || section === 'Статистика')
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {metrics.map(([label, value, icon]) => (
            <div key={label} className={`${surface} min-w-0 p-4 sm:p-5`}>
              <span className="mb-3 grid size-10 place-items-center rounded-2xl bg-soft text-accent">
                <Icon name={icon} size={20} />
              </span>
              <div className="text-sm text-muted">{label}</div>
              <strong className="mt-1 block break-words text-xl sm:text-2xl">{value}</strong>
            </div>
          ))}
        </div>
        <Chart values={adminChart} />
      </div>
    )
  if (section === 'Модерация')
    return (
      <div className="space-y-4">
        <DataList
          headers={['Товар', 'Магазин', 'Цена', 'Статус', 'Действия']}
          rows={products.map((p) => [
            p.name,
            p.shop,
            money(p.price),
            p.status || 'Опубликован',
            <div className="flex flex-col gap-1">
              <button
                className={secondary}
                disabled={(p.status || 'Опубликован') === 'Опубликован'}
                onClick={() => setProducts((prev) => prev.map((x) => (x.id === p.id ? { ...x, status: 'Опубликован' } : x)))}
              >
                Одобрить
              </button>
              <button
                className={secondary}
                disabled={p.status === 'Отклонён'}
                onClick={() => setProducts((prev) => prev.map((x) => (x.id === p.id ? { ...x, status: 'Отклонён' } : x)))}
              >
                Отклонить
              </button>
            </div>,
          ])}
        />
      </div>
    )
  if (section === 'Заказы') return <OrderTable list={orders} />
  if (section === 'Продавцы' || section === 'Подписки') {
    const subs = section === 'Подписки'
    return (
      <DataList
        headers={
          subs
            ? ['Магазин', 'Подписка', 'Оплачена до', 'Действие']
            : ['Магазин', 'Продано', 'Выручка', 'Подписка', 'Оплачена до', 'Действие']
        }
        rows={stores.map((s) => [
          s.name,
          ...(subs ? [] : [s.sold, money(s.sum)]),
          <b className={s.late ? 'text-danger' : 'text-accent'}>{s.late ? 'Просрочена' : 'Активна'}</b>,
          <span className={s.late ? 'font-semibold text-danger' : ''}>{s.due}</span>,
          subs ? (
            s.late ? (
              <button
                className={secondary}
                disabled={reminders.includes(s.name)}
                onClick={() => {
                  setReminders((prev) => [...prev, s.name])
                  setNotice('Напоминание отмечено в демо')
                }}
              >
                {reminders.includes(s.name) ? 'Отмечено' : 'Напомнить'}
              </button>
            ) : (
              '—'
            )
          ) : (
            <button
              className={secondary}
              onClick={() => setStores((prev) => prev.map((x) => (x.name === s.name ? { ...x, blocked: !x.blocked } : x)))}
            >
              {s.blocked ? 'Разблокировать' : 'Заблокировать'}
            </button>
          ),
        ])}
      />
    )
  }
  if (section === 'Покупатели')
    return (
      <DataList
        headers={['Имя', 'Заказы', 'Сумма заказов']}
        rows={[...new Set(orders.map((o) => o.who))].map((w) => [
          w,
          orders.filter((o) => o.who === w).length,
          money(orders.filter((o) => o.who === w).reduce((n, o) => n + o.sum, 0)),
        ])}
      />
    )
  return (
    <DataList
      headers={['Жалоба', 'Объект', 'Статус', 'Действие']}
      rows={reports.map((r, i) => [
        r.label,
        r.target,
        r.status,
        <button
          className={secondary}
          disabled={r.status === 'Решена'}
          onClick={() => setReports((prev) => prev.map((x, j) => (i === j ? { ...x, status: 'Решена' } : x)))}
        >
          Закрыть
        </button>,
      ])}
    />
  )
}
