import { createHash, randomBytes } from 'node:crypto'
import type { Redis } from 'ioredis'

export const SESSION_SECONDS = 30 * 24 * 60 * 60
// Администратор входит заново каждые 12 часов и после часа без действий.
export const ADMIN_SESSION_SECONDS = 12 * 60 * 60
export const ADMIN_IDLE_SECONDS = 60 * 60

// В Redis лежит только хэш токена: по копии базы сессий войти нельзя.
export const sessionId = (token: string) => createHash('sha256').update(token).digest('hex')

export interface Session {
  userId: string
  // Вход администратора: короткий срок. mfa — подтверждён вторым кодом.
  admin: boolean
  mfa: boolean
}

export function createSessions(redis: Redis) {
  return {
    async create(userId: string, admin?: { mfa: boolean }): Promise<string> {
      const token = randomBytes(32).toString('base64url')
      const id = sessionId(token)
      const value = admin ? `${userId}|${Date.now() + ADMIN_SESSION_SECONDS * 1000}|${admin.mfa ? 1 : 0}` : userId
      await redis
        .multi()
        .set(`session:${id}`, value, 'EX', admin ? ADMIN_IDLE_SECONDS : SESSION_SECONDS)
        .sadd(`user-sessions:${userId}`, id)
        .expire(`user-sessions:${userId}`, SESSION_SECONDS)
        .exec()
      return token
    },
    // Срок обычного входа отсчитывается от входа и не продлевается: украденная сессия не живёт вечно.
    // active — запрос вызван действием человека: только он отодвигает «час без действий».
    async read(token: string, active: boolean): Promise<Session | null> {
      const key = `session:${sessionId(token)}`
      const value = await redis.get(key)
      if (!value) return null
      const [userId = '', deadline, mfa] = value.split('|')
      if (!deadline) return { userId, admin: false, mfa: false }
      const left = Math.ceil((Number(deadline) - Date.now()) / 1000)
      if (left <= 0) {
        await redis.del(key)
        return null
      }
      if (active) await redis.expire(key, Math.min(left, ADMIN_IDLE_SECONDS))
      return { userId, admin: true, mfa: mfa === '1' }
    },
    async destroy(token: string): Promise<void> {
      await redis.del(`session:${sessionId(token)}`)
    },
    async destroyAll(userId: string): Promise<void> {
      const ids = await redis.smembers(`user-sessions:${userId}`)
      await redis.del(`user-sessions:${userId}`, ...ids.map((id) => `session:${id}`))
    },
  }
}
export type Sessions = ReturnType<typeof createSessions>
