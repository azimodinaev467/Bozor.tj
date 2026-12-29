import type { PushSubscriptionInput } from '@bozor/shared'
import type pg from 'pg'
import type { PushTarget } from './push.sender'

const PER_USER = 10

export function createPushRepository(pool: pg.Pool) {
  return {
    // Устройство принадлежит тому, кто вошёл на нём последним.
    async save(userId: string, { endpoint, keys }: PushSubscriptionInput) {
      await pool.query(
        `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth) VALUES ($1, $2, $3, $4)
         ON CONFLICT (endpoint) DO UPDATE SET user_id = $1, p256dh = $3, auth = $4`,
        [userId, endpoint, keys.p256dh, keys.auth],
      )
      await pool.query(
        'DELETE FROM push_subscriptions WHERE user_id = $1 AND id NOT IN (SELECT id FROM push_subscriptions WHERE user_id = $1 ORDER BY id DESC LIMIT $2)',
        [userId, PER_USER],
      )
    },
    async remove(userId: string, endpoint: string) {
      await pool.query('DELETE FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2', [userId, endpoint])
    },
    async removeAll(userId: string) {
      await pool.query('DELETE FROM push_subscriptions WHERE user_id = $1', [userId])
    },
    async drop(endpoint: string) {
      await pool.query('DELETE FROM push_subscriptions WHERE endpoint = $1', [endpoint])
    },
    async of(userId: string): Promise<PushTarget[]> {
      const { rows } = await pool.query<PushTarget>('SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = $1', [userId])
      return rows
    },
  }
}
export type PushRepository = ReturnType<typeof createPushRepository>
