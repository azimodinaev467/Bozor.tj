'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { Icon } from '@/components/icon'
import { Logo } from '@/components/logo'
import { secondary, wrap, surface } from '@/lib/styles'
import { panelNav } from '@/features/demo/seed'
import { useStore } from '@/features/demo/store'
import { SharedModals } from '@/features/demo/shared-modals'
import { AdminSupport } from '@/features/chat/admin-support'
import { AdminAudit } from '@/features/audit/admin-audit'
import { UnreadBadge } from '@/features/chat/badge'
import { AdminComplaints } from '@/features/orders/admin-complaints'
import { AdminOrders } from '@/features/orders/admin-orders'
import { AdminPayouts } from '@/features/orders/admin-payouts'
import { AdminReviews } from '@/features/orders/admin-reviews'
import { PushReminder } from '@/features/push/push-reminder'
import { AdminShops } from '@/features/sellers/admin-shops'
import { useLogout } from '@/features/auth/api'
import { PanelBody } from '@/features/panel/panel-body'
import { AdminApplications } from '@/features/sellers/admin-applications'
import { useShop } from '@/features/sellers/api'
import { SellerHome, sellerPaths, soonSections } from '@/features/sellers/seller-home'
import { BusyButton } from '@/components/busy'

const tab = {
  row: 'min-h-11 gap-3 px-3 text-left text-sm',
  // Плитка на телефоне, строка на компьютере.
  tile: 'min-h-16 flex-col justify-center gap-1 px-1 text-center text-xs lg:min-h-11 lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-left lg:text-sm',
}

export function Panel({ admin }: { admin: boolean }) {
  const store = useStore()
  const { drawer, setDrawer, panelGo } = store
  const pathname = usePathname()
  const section = admin ? store.section : (Object.keys(sellerPaths).find((name) => sellerPaths[name] === pathname) ?? 'Обзор')
  const panel = admin ? 'Администратор' : 'Продавец'
  const logout = useLogout()
  const shop = useShop(!admin)
  const shopName = shop.data?.name ?? ''
  // Повторное нажатие на раздел открывает его заново: например, закрывает форму товара.
  const [visit, setVisit] = useState(0)
  const openSection = (label: string) => {
    setVisit(visit + 1)
    if (admin) return panelGo(label)
    const path = sellerPaths[label] ?? '/seller'
    // Без запроса к серверу: доступ уже проверен, данные разделы берут из API сами.
    if (path !== pathname) window.history.pushState(null, '', path)
    window.scrollTo(0, 0)
  }
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="bg-header text-header-ink">
        <div className={`${wrap} flex min-h-16 items-center justify-between gap-3 py-2`}>
          <Logo onClick={() => openSection('Обзор')} />
          <div className="flex items-center gap-2">
            <span className="hidden text-sm font-semibold sm:inline">{admin ? 'Администратор' : `Продавец · ${shopName}`}</span>
            <Link
              href="/"
              prefetch={false}
              className="flex min-h-11 cursor-pointer items-center rounded-2xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-dark"
            >
              На сайт
            </Link>
            <BusyButton
              busy={logout.isPending || logout.isSuccess}
              onClick={() => logout.mutate()}
              className="min-h-11 cursor-pointer rounded-2xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-dark"
            >
              {logout.isError ? 'Не вышло, повторить' : 'Выйти'}
            </BusyButton>
          </div>
        </div>
      </header>
      <main className={`${wrap} grid gap-5 py-6 lg:grid-cols-[230px_minmax(0,1fr)] lg:py-9`}>
        <aside className={`${surface} h-fit p-2 lg:p-3`}>
          {admin && (
            <button className={`${secondary} w-full justify-start lg:hidden`} aria-expanded={drawer} onClick={() => setDrawer(!drawer)}>
              <Icon name="menu" /> Меню панели
            </button>
          )}
          {/* У продавца на телефоне все разделы на виду и открываются одним касанием. */}
          <nav
            aria-label="Разделы панели"
            className={admin ? `${drawer ? 'grid' : 'hidden'} gap-1 pt-2 lg:grid lg:pt-0` : 'grid grid-cols-3 gap-1 lg:grid-cols-1'}
          >
            {panelNav[panel].map(([label, icon]) => (
              <button
                key={label}
                aria-current={section === label ? 'page' : undefined}
                onClick={() => openSection(label)}
                className={`flex cursor-pointer items-center rounded-2xl font-semibold ${admin ? tab.row : tab.tile} ${section === label ? 'bg-brand text-white' : 'hover:bg-soft'}`}
              >
                <Icon name={icon} size={19} />
                {label}
                {label === (admin ? 'Поддержка' : 'Чаты') && <UnreadBadge side={admin ? 'staff' : 'seller'} />}
                {!admin && label in soonSections && (
                  <span className="text-[11px] leading-none font-normal opacity-70 lg:ml-auto lg:text-xs">Скоро</span>
                )}
              </button>
            ))}
          </nav>
        </aside>
        <div className="min-w-0">
          <div className="mb-5">
            <p className="text-sm font-semibold text-brand">{admin ? 'Панель администратора' : `Кабинет продавца · ${shopName}`}</p>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">{section}</h1>
          </div>
          {!admin ? (
            <div className="grid gap-4">
              <PushReminder />
              <SellerHome key={visit} shop={shop} section={section} open={openSection} />
            </div>
          ) : section === 'Заявки' ? (
            <AdminApplications />
          ) : section === 'Подписки' || section === 'Продавцы' ? (
            <AdminShops />
          ) : section === 'Жалобы' ? (
            <AdminComplaints />
          ) : section === 'Отзывы' ? (
            <AdminReviews />
          ) : section === 'Выплаты' ? (
            <AdminPayouts />
          ) : section === 'Заказы' ? (
            <AdminOrders />
          ) : section === 'Поддержка' ? (
            <AdminSupport />
          ) : section === 'Журнал' ? (
            <AdminAudit />
          ) : (
            <>
              <p className="mb-4 text-sm text-muted">Демонстрационные данные: настоящие появятся на следующих этапах.</p>
              <PanelBody />
            </>
          )}
        </div>
      </main>
      <SharedModals />
    </div>
  )
}
