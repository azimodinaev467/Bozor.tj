import type { Notification } from '@bozor/shared'
import type pg from 'pg'

const PAGE = 20

export async function addNotification(
  client: pg.PoolClient,
  userId: string,
  type: Notification['type'],
  payload: Notification['payload'],
): Promise<void> {
  await client.query('INSERT INTO notifications (user_id, type, payload) VALUES ($1, $2, $3)', [userId, type, payload])
}

export function createNotificationsRepository(pool: pg.Pool) {
  return {
    // Всегда только свои: id пользователя берётся из сессии.
    async list(userId: string, cursor?: string): Promise<{ items: Notification[]; nextCursor: string | null }> {
      const { rows } = await pool.query<Omit<Notification, 'createdAt'> & { createdAt: Date }>(
        `SELECT id, type, payload, read_at IS NOT NULL AS read, created_at AS "createdAt"
         FROM notifications WHERE user_id = $1 AND ($2::bigint IS NULL OR id < $2)
         ORDER BY id DESC LIMIT $3`,
        [userId, cursor ?? null, PAGE + 1],
      )
      const items = rows.slice(0, PAGE).map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }))
      return { items, nextCursor: rows.length > PAGE ? (items.at(-1)?.id ?? null) : null }
    },
    async markRead(userId: string): Promise<void> {
      await pool.query('UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL', [userId])
    },
  }
}
