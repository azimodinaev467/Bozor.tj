import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import type { Redis } from 'ioredis'
import { AppError } from '../../errors/app-error'

const TTL_SECONDS = 5 * 60

const failed = () => new AppError(403, 'BOT_CHECK', 'Не удалось проверить запрос. Обновите страницу и повторите')

export function zeroBits(hash: Buffer): number {
  let bits = 0
  for (const byte of hash) {
    if (byte) return bits + Math.clz32(byte) - 24
    bits += 8
  }
  return bits
}

// Проверка от ботов без внешних сервисов: перед SMS браузер решает задачу, на которую уходят доли секунды.
// Человеку это незаметно, а массовая отправка стоит нападающему вычислений.
export function createBotCheck(deps: { redis: Redis; secret: string; bits: number }) {
  const sign = (value: string) => createHmac('sha256', deps.secret).update(`pow:${value}`).digest('base64url')
  return {
    issue() {
      const value = `${Date.now() + TTL_SECONDS * 1000}.${randomBytes(12).toString('base64url')}`
      return { challenge: `${value}.${sign(value)}`, bits: deps.bits }
    },
    // Задача своя, не просроченная, решена и ещё не использована.
    async verify(challenge: string, nonce: string): Promise<void> {
      if (!deps.bits) return
      const [expires = '', random = '', signature = ''] = challenge.split('.')
      const expected = Buffer.from(sign(`${expires}.${random}`))
      const given = Buffer.from(signature)
      if (given.length !== expected.length || !timingSafeEqual(given, expected) || Number(expires) < Date.now()) throw failed()
      if (zeroBits(createHash('sha256').update(`${challenge}:${nonce}`).digest()) < deps.bits) throw failed()
      if (!(await deps.redis.set(`pow:${signature}`, '1', 'EX', TTL_SECONDS, 'NX'))) throw failed()
    },
  }
}
export type BotCheck = ReturnType<typeof createBotCheck>
