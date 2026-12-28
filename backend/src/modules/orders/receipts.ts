import { createHmac, timingSafeEqual } from 'node:crypto'

// QR получения выводится из секрета и случайного значения заказа:
// утечка базы его не раскрывает, а подобрать QR невозможно.
export function createReceipts(secret: string) {
  const mac = (orderId: string, nonce: string) => createHmac('sha256', secret).update(`qr:${orderId}:${nonce}`).digest()
  const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

  const qr = (orderId: string, nonce: string) => `bz1.${orderId}.${mac(orderId, nonce).toString('base64url').slice(0, 32)}`

  return {
    qr,
    orderIdOf: (token: string) => /^bz1\.(\d{1,18})\.[\w-]{32}$/.exec(token)?.[1],
    matchesQr: (token: string, orderId: string, nonce: string) => same(token, qr(orderId, nonce)),
  }
}
export type Receipts = ReturnType<typeof createReceipts>
