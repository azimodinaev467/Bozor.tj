import { QR_SECONDS } from '@bozor/shared'
import { createHmac, timingSafeEqual } from 'node:crypto'

const WINDOW = QR_SECONDS * 1000
// Сканирование на последней секунде доходит до сервера уже в следующей минуте.
const GRACE = 5000

// QR получения выводится из секрета, случайного значения заказа и номера минуты:
// утечка базы его не раскрывает, подобрать нельзя, а фото старого QR бесполезно.
export function createReceipts(secret: string) {
  const windowAt = (now: number) => Math.floor(now / WINDOW)
  const sign = (orderId: string, nonce: string, window: number) => {
    const mac = createHmac('sha256', secret).update(`qr:${orderId}:${nonce}:${window}`).digest('base64url').slice(0, 32)
    return `bz2.${orderId}.${window}.${mac}`
  }
  const parse = (token: string) => {
    const found = /^bz2\.(\d{1,18})\.(\d{1,12})\.[\w-]{32}$/.exec(token)
    return found ? { orderId: found[1] as string, window: Number(found[2]) } : null
  }

  return {
    parse,
    issue: (orderId: string, nonce: string, now = Date.now()) => ({
      token: sign(orderId, nonce, windowAt(now)),
      expiresIn: WINDOW - (now % WINDOW),
    }),
    // 'bad' — подделка или чужой заказ, 'expired' — настоящий, но уже сменившийся QR.
    check(token: string, orderId: string, nonce: string, now = Date.now()): 'ok' | 'expired' | 'bad' {
      const window = parse(token)?.window
      if (window === undefined) return 'bad'
      const expected = sign(orderId, nonce, window)
      if (token.length !== expected.length || !timingSafeEqual(Buffer.from(token), Buffer.from(expected))) return 'bad'
      const current = windowAt(now)
      return window === current || (window === current - 1 && now % WINDOW < GRACE) ? 'ok' : 'expired'
    },
  }
}
export type Receipts = ReturnType<typeof createReceipts>
