import type { Redis } from 'ioredis'
import { TooManyRequestsError } from '../errors/app-error'

// Счётчик и срок жизни ставятся одной операцией, чтобы ключ не остался вечным.
const INCREMENT = `
local n = redis.call('INCRBY', KEYS[1], ARGV[2])
if n == tonumber(ARGV[2]) then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
return { n, redis.call('PTTL', KEYS[1]) }
`

// Вернуть попытку, которая оказалась законной: считаются только неудачи.
const REFUND = `
if tonumber(redis.call('GET', KEYS[1]) or '0') > 0 then return redis.call('DECR', KEYS[1]) end
return 0
`

export function createRateLimiter(redis: Redis) {
  return {
    // cost — сколько израсходовать за раз: например, число загружаемых байт.
    async consume(key: string, limit: number, windowSeconds: number, cost = 1): Promise<number> {
      const [count, ttl] = (await redis.eval(INCREMENT, 1, `limit:${key}`, windowSeconds * 1000, cost)) as [number, number]
      if (count > limit) throw new TooManyRequestsError(Math.ceil(ttl / 1000))
      return count
    },
    // Сколько уже израсходовано, ничего не добавляя.
    async used(key: string): Promise<number> {
      return Number(await redis.get(`limit:${key}`))
    },
    // То же, что consume, но отказ возвращается значением: вызывающий сам решает, что делать дальше.
    async allow(key: string, limit: number, windowSeconds: number): Promise<boolean> {
      const [count] = (await redis.eval(INCREMENT, 1, `limit:${key}`, windowSeconds * 1000, 1)) as [number, number]
      return count <= limit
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
