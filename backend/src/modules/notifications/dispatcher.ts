import { notificationMessage, type Notification } from '@bozor/shared'
import type pg from 'pg'
import type { Logger } from 'pino'
import type { PushRepository } from '../push/push.repository'
import type { PushSender } from '../push/push.sender'
import type { SmsSender } from '../sms/sms.sender'

// Если push не дошёл ни на одно устройство, об этом сообщается по SMS.
const BY_SMS: Notification['type'][] = ['order.new', 'order.arrived', 'order.delivered', 'admin.login']

interface Pending {
  id: string
  userId: string
  phone: string
  type: Notification['type']
  payload: Notification['payload']
  createdAt: Date
}

export function createDispatcher(deps: {
  pool: pg.Pool
  subscriptions: PushRepository
  push: PushSender | null
  sms: SmsSender
  siteUrl: string
  logger: Logger
}) {
  const { pool, subscriptions, push, sms, logger } = deps

  async function viaPush(note: Pending, body: string, url: string): Promise<boolean> {
    if (!push) return false
    let sent = false
    for (const target of await subscriptions.of(note.userId)) {
      try {
        const action = note.type === 'order.delivered' ? { title: 'Я не получил', url: `${url}?dispute=1` } : undefined
        const result = await push.send(target, { title: 'Bozor.tj', body, url, action })
        if (result === 'gone') await subscriptions.drop(target.endpoint)
        else sent = true
      } catch (error) {
        logger.warn({ err: error, notificationId: note.id }, 'push не отправлен')
      }
    }
    return sent
  }

  return async function dispatch(): Promise<void> {
    for (;;) {
      // Сначала отметка, потом отправка: несколько копий сервера не пришлют сообщение дважды.
      const { rows } = await pool.query<Pending>(
        `UPDATE notifications n SET dispatched_at = now() FROM users u
         WHERE u.id = n.user_id AND n.id IN
           (SELECT id FROM notifications WHERE dispatched_at IS NULL ORDER BY id LIMIT 20 FOR UPDATE SKIP LOCKED)
         RETURNING n.id, n.user_id AS "userId", u.phone, n.type, n.payload, n.created_at AS "createdAt"`,
      )
      if (!rows.length) return
      for (const note of rows) {
        const { text, url } = notificationMessage(note.type, note.payload)
        if ((await viaPush(note, text, url)) || !BY_SMS.includes(note.type)) continue
        await sms
          .send({ phone: note.phone, text: `${text} ${deps.siteUrl}${url}`, txnId: `n${note.id}-${note.createdAt.getTime()}` })
          .catch((error: unknown) => logger.warn({ err: error, notificationId: note.id }, 'SMS не отправлен'))
      }
    }
  }
}
