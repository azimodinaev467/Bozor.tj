import { createHmac, timingSafeEqual } from 'node:crypto'

// QR и цифровой код получения выводятся из секрета и случайного значения заказа:
// утечка базы их не раскрывает, а подобрать QR невозможно.
export function createReceipts(secret: string) {
  const mac = (kind: string, orderId: string, nonce: string) => createHmac('sha256', secret).update(`${kind}:${orderId}:${nonce}`).digest()
  const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

  const qr = (orderId: string, nonce: string) => `bz1.${orderId}.${mac('qr', orderId, nonce).toString('base64url').slice(0, 32)}`
  const code = (orderId: string, nonce: string) => String(mac('code', orderId, nonce).readUInt32BE(0) % 1_000_000).padStart(6, '0')

  return {
    qr,
    code,
    orderIdOf: (token: string) => /^bz1\.(\d{1,18})\.[\w-]{32}$/.exec(token)?.[1],
    matchesQr: (token: string, orderId: string, nonce: string) => same(token, qr(orderId, nonce)),
    matchesCode: (value: string, orderId: string, nonce: string) => same(value, code(orderId, nonce)),
  }
}
export type Receipts = ReturnType<typeof createReceipts>
