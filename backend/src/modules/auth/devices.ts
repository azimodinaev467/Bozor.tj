import { randomBytes } from 'node:crypto'
import type pg from 'pg'
import { withTransaction } from '../../db/pool'
import { sessionId } from './sessions'

export const DEVICE_SECONDS = 365 * 24 * 60 * 60
const DEVICES_PER_USER = 10

// В базе только хэш: по её копии чужое устройство не изобразить.
export function createDevices(pool: pg.Pool) {
  return {
    async knows(token: string, phone: string): Promise<boolean> {
      const result = await pool.query(
        'SELECT 1 FROM user_devices d JOIN users u ON u.id = d.user_id WHERE d.token_hash = $1 AND u.phone = $2',
        [sessionId(token), phone],
      )
      return Boolean(result.rowCount)
    },
    // Токен меняется при каждом входе: подсунутый заранее не становится знакомым.
    // Другие люди с того же браузера переезжают на новый токен вместе с ним.
    remember(userId: string, previous?: string): Promise<string> {
      const token = randomBytes(32).toString('base64url')
      return withTransaction(pool, async (client) => {
        if (previous)
          await client.query('UPDATE user_devices SET token_hash = $2 WHERE token_hash = $1', [sessionId(previous), sessionId(token)])
        await client.query(
          `INSERT INTO user_devices (user_id, token_hash) VALUES ($1, $2)
           ON CONFLICT (user_id, token_hash) DO UPDATE SET last_used_at = now()`,
          [userId, sessionId(token)],
        )
        await client.query(
          `DELETE FROM user_devices WHERE user_id = $1 AND token_hash NOT IN
             (SELECT token_hash FROM user_devices WHERE user_id = $1 ORDER BY last_used_at DESC LIMIT $2)`,
          [userId, DEVICES_PER_USER],
        )
        return token
      })
    },
    async forget(userId: string): Promise<void> {
      await pool.query('DELETE FROM user_devices WHERE user_id = $1', [userId])
    },
  }
}
export type Devices = ReturnType<typeof createDevices>
