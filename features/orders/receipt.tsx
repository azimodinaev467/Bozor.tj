'use client'

import type { BuyerOrder } from '@bozor/shared'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { surface } from '@/lib/styles'

export function Receipt({ receipt }: { receipt: NonNullable<BuyerOrder['receipt']> }) {
  const [image, setImage] = useState<string | null>(null)
  useEffect(() => {
    let actual = true
    void QRCode.toDataURL(receipt.qr, { width: 512, margin: 2 }).then((url) => actual && setImage(url))
    return () => void (actual = false)
  }, [receipt.qr])
  return (
    <div className={`${surface} grid justify-items-center gap-3 p-5 text-center`}>
      <p className="text-2xl leading-tight font-extrabold text-danger">Показывайте QR только после проверки товара</p>
      {image ? (
        <img src={image} alt="QR-код получения заказа" className="size-64 max-w-full" />
      ) : (
        <div className="size-64 max-w-full rounded-2xl bg-soft" />
      )}
      {receipt.codeLocked ? (
        <p className="text-sm font-semibold">Попытки ввода кода закончились. Курьер может только отсканировать QR.</p>
      ) : (
        <p className="text-sm">
          Если камера не работает, назовите код:
          <strong className="block text-3xl tracking-[0.3em]">{receipt.code}</strong>
        </p>
      )}
    </div>
  )
}
