'use client'

import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { BusyButton } from '@/components/busy'
import { FormError } from '@/features/auth/auth-card'
import { primary, secondary, surface } from '@/lib/styles'
import { useQr } from './api'

export function Receipt({ orderId }: { orderId: string }) {
  const [shown, setShown] = useState(false)
  return (
    <div className={`${surface} grid justify-items-center gap-3 p-5 text-center`}>
      <p className="text-2xl leading-tight font-extrabold text-danger">
        Никому не отправляйте фото QR. Показывайте только после получения товара
      </p>
      {shown ? (
        <>
          <LiveQr orderId={orderId} />
          <button type="button" className={secondary} onClick={() => setShown(false)}>
            Скрыть QR
          </button>
        </>
      ) : (
        <button type="button" className={primary} onClick={() => setShown(true)}>
          Показать QR
        </button>
      )}
      <p className="text-sm">Если отсканировать не получается, обратитесь к администратору площадки.</p>
    </div>
  )
}

// QR меняется каждую минуту. Устаревшую картинку не показываем: вместо неё сразу запрашивается новая.
function LiveQr({ orderId }: { orderId: string }) {
  const found = useQr(orderId)
  const [now, setNow] = useState(() => Date.now())
  const [drawn, setDrawn] = useState<{ token: string; url: string }>()
  const token = found.data?.token
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    if (!token) return
    let actual = true
    void QRCode.toDataURL(token, { width: 512, margin: 2 }).then((url) => actual && setDrawn({ token, url }))
    return () => void (actual = false)
  }, [token])
  const left = found.data ? Math.min(60, Math.ceil((found.data.until - now) / 1000)) : 0
  if (left > 0 && drawn && drawn.token === token)
    return (
      <>
        <img src={drawn.url} alt="QR-код получения заказа" className="size-64 max-w-full" />
        <p className="text-sm text-muted">Обновится через {left} с</p>
      </>
    )
  return (
    <>
      <div className="size-64 max-w-full rounded-2xl bg-soft" />
      {found.isError ? (
        <>
          <FormError error={found.error} />
          <BusyButton type="button" className={secondary} busy={found.isFetching} onClick={() => void found.refetch()}>
            Повторить
          </BusyButton>
        </>
      ) : (
        <p className="text-sm text-muted">Получаем новый QR…</p>
      )}
    </>
  )
}
