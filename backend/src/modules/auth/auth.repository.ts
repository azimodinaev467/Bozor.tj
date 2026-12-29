import type { Role } from '@bozor/shared'
import type pg from 'pg'
import { withTransaction } from '../../db/pool'

export interface UserRecord {
  id: string
  name: string
  phone: string
  avatar: string | null
  passwordHash: string
  blocked: boolean
  // Включён ли второй код из приложения.
  totp: boolean
  roles: Role[]
  // Заполняется при проверке входа, когда роль администратора не действует без второго кода.
  secondFactor?: 'setup' | 'login'
}

const SELECT_USER = `
  SELECT u.id, u.name, u.phone, u.avatar, u.password_hash AS "passwordHash", u.blocked_at IS NOT NULL AS blocked,
         EXISTS (SELECT 1 FROM user_totp t WHERE t.user_id = u.id) AS totp,
         COALESCE(array_agg(r.role) FILTER (WHERE r.role IS NOT NULL), '{}') AS roles
  FROM users u LEFT JOIN user_roles r ON r.user_id = u.id`

export type CodePurpose = 'register' | 'reset_password'

export function createAuthRepository(pool: pg.Pool) {
  const findOne = async (where: string, value: string): Promise<UserRecord | undefined> =>
    (await pool.query<UserRecord>(`${SELECT_USER} WHERE ${where} = $1 GROUP BY u.id`, [value])).rows[0]

  // Код гасится ровно один раз: из двух одновременных запросов проходит один.
  const consume = async (client: pg.PoolClient, codeId: string) =>
    (await client.query('UPDATE sms_codes SET consumed_at = now() WHERE id = $1 AND consumed_at IS NULL', [codeId])).rowCount === 1

  return {
    findById: (id: string) => findOne('u.id', id),
    findByPhone: (phone: string) => findOne('u.phone', phone),

    // Возвращает прежний файл. Строка блокируется, чтобы две загрузки подряд не оставили лишний.
    async setAvatar(userId: string, file: string): Promise<string | null> {
      const result = await pool.query<{ previous: string | null }>(
        `UPDATE users u SET avatar = $2 FROM (SELECT id, avatar FROM users WHERE id = $1 FOR UPDATE) old
         WHERE u.id = old.id RETURNING old.avatar AS previous`,
        [userId, file],
      )
      return result.rows[0]?.previous ?? null
    },
    async saveCode(code: {
      phone: string
      purpose: CodePurpose
      hash: string
      txnId: string
      ttlSeconds: number
      requester: string
    }): Promise<string> {
      const result = await pool.query<{ id: string }>(
        `INSERT INTO sms_codes (phone, purpose, code_hash, txn_id, expires_at, requester)
         VALUES ($1, $2, $3, $4, now() + make_interval(secs => $5), $6) RETURNING id`,
        [code.phone, code.purpose, code.hash, code.txnId, code.ttlSeconds, code.requester],
      )
      return (result.rows[0] as { id: string }).id
    },
    async setMessageId(codeId: string, msgId: string): Promise<void> {
      await pool.query('UPDATE sms_codes SET msg_id = $2 WHERE id = $1', [codeId, msgId])
    },
    async deleteCode(codeId: string): Promise<void> {
      await pool.query('DELETE FROM sms_codes WHERE id = $1', [codeId])
    },
    // Попытка засчитывается до сравнения, поэтому параллельный перебор не обходит лимит.
    async takeAttempt(phone: string, purpose: CodePurpose, requester: string, maxAttempts: number) {
      const result = await pool.query<{ id: string; hash: string }>(
        `UPDATE sms_codes SET attempts = attempts + 1
         WHERE id = (SELECT id FROM sms_codes WHERE phone = $1 AND purpose = $2 AND requester = $3 ORDER BY id DESC LIMIT 1)
           AND consumed_at IS NULL AND expires_at > now() AND attempts < $4
         RETURNING id, code_hash AS hash`,
        [phone, purpose, requester, maxAttempts],
      )
      return result.rows[0]
    },

    createBuyer(codeId: string, user: { name: string; phone: string; passwordHash: string }): Promise<string | undefined> {
      return withTransaction(pool, async (client) => {
        if (!(await consume(client, codeId))) return undefined
        const created = await client.query<{ id: string }>(
          'INSERT INTO users (name, phone, password_hash) VALUES ($1, $2, $3) ON CONFLICT (phone) DO NOTHING RETURNING id',
          [user.name, user.phone, user.passwordHash],
        )
        const id = created.rows[0]?.id
        if (id) await client.query("INSERT INTO user_roles (user_id, role) VALUES ($1, 'buyer')", [id])
        return id
      })
    },
    changePassword(codeId: string, userId: string, passwordHash: string): Promise<boolean> {
      return withTransaction(pool, async (client) => {
        if (!(await consume(client, codeId))) return false
        await client.query('UPDATE users SET password_hash = $2 WHERE id = $1', [userId, passwordHash])
        return true
      })
    },
  }
}
export type AuthRepository = ReturnType<typeof createAuthRepository>
