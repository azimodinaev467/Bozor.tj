import { createHash, randomBytes } from 'node:crypto'
import type { Redis } from 'ioredis'

export const SESSION_SECONDS = 30 * 24 * 60 * 60

// В Redis лежит только хэш токена: по копии базы сессий войти нельзя.
export const sessionId = (token: string) => createHash('sha256').update(token).digest('hex')

export function createSessions(redis: Redis) {
  return {
    async create(userId: string): Promise<string> {
      const token = randomBytes(32).toString('base64url')
      const id = sessionId(token)
      await redis
        .multi()
        .set(`session:${id}`, userId, 'EX', SESSION_SECONDS)
        .sadd(`user-sessions:${userId}`, id)
        .expire(`user-sessions:${userId}`, SESSION_SECONDS)
        .exec()
      return token
    },
    async userId(token: string): Promise<string | null> {
      const userId = await redis.getex(`session:${sessionId(token)}`, 'EX', SESSION_SECONDS)
      // Список сессий должен жить не меньше самих сессий, иначе смена пароля их не найдёт.
      if (userId) await redis.expire(`user-sessions:${userId}`, SESSION_SECONDS)
      return userId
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
