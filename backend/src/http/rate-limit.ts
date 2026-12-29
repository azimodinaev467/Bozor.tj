import type { Redis } from 'ioredis'
import { TooManyRequestsError } from '../errors/app-error'

// Счётчик и срок жизни ставятся одной операцией, чтобы ключ не остался вечным.
const INCREMENT = `
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
return { n, redis.call('PTTL', KEYS[1]) }
`

// Вернуть попытку, которая оказалась законной: считаются только неудачи.
const REFUND = `
if tonumber(redis.call('GET', KEYS[1]) or '0') > 0 then return redis.call('DECR', KEYS[1]) end
return 0
`

export function createRateLimiter(redis: Redis) {
  return {
    async consume(key: string, limit: number, windowSeconds: number): Promise<void> {
      const [count, ttl] = (await redis.eval(INCREMENT, 1, `limit:${key}`, windowSeconds * 1000)) as [number, number]
      if (count > limit) throw new TooManyRequestsError(Math.ceil(ttl / 1000))
    },
    async refund(key: string): Promise<void> {
      await redis.eval(REFUND, 1, `limit:${key}`)
    },
    async reset(key: string): Promise<void> {
      await redis.del(`limit:${key}`)
    },
  }
}
export type RateLimiter = ReturnType<typeof createRateLimiter>
