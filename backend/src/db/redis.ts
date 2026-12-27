import { Redis } from 'ioredis'
import type { Logger } from 'pino'

export function createRedis(url: string, logger: Logger): Redis {
  const redis = new Redis(url, {
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    retryStrategy: (attempt) => Math.min(attempt * 500, 10_000),
  })
  let reported = false
  redis.on('error', (error) => {
    if (!reported) logger.error({ err: error }, 'redis: нет соединения')
    reported = true
  })
  redis.on('ready', () => {
    reported = false
  })
  return redis
}
