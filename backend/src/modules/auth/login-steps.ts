import type { Redis } from 'ioredis'
import { sessionId } from './sessions'

export const STEP_SECONDS = 5 * 60

// Попытка засчитывается только у существующей записи, иначе ключ остался бы вечным.
const ATTEMPT = `
if redis.call('EXISTS', KEYS[1]) == 0 then return nil end
local n = redis.call('HINCRBY', KEYS[1], 'attempts', 1)
return { redis.call('HGET', KEYS[1], 'userId'), redis.call('HGET', KEYS[1], 'hash'), n }
`

// Второй шаг входа (код из SMS или из приложения), привязанный к браузеру, который ввёл пароль.
export function createLoginSteps(redis: Redis, kind: 'login-step' | 'totp-step' = 'login-step') {
  const key = (flow: string) => `${kind}:${sessionId(flow)}`
  return {
    async has(flow: string, phone: string): Promise<boolean> {
      return (await redis.hget(key(flow), 'phone')) === phone
    },
    // userId пустой — запись-пустышка: снаружи она не отличается от настоящей.
    async put(flow: string, step: { phone: string; userId: string; hash: string }): Promise<void> {
      await redis
        .multi()
        .del(key(flow))
        .hset(key(flow), { ...step, attempts: 0 })
        .expire(key(flow), STEP_SECONDS)
        .exec()
    },
    async attempt(flow: string): Promise<{ userId: string; hash: string; attempts: number } | undefined> {
      const found = (await redis.eval(ATTEMPT, 1, key(flow))) as [string, string, number] | null
      return found ? { userId: found[0], hash: found[1], attempts: found[2] } : undefined
    },
    // true получает только один из одновременных запросов.
    async finish(flow: string): Promise<boolean> {
      return (await redis.del(key(flow))) === 1
    },
  }
}
export type LoginSteps = ReturnType<typeof createLoginSteps>
