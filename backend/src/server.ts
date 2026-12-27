import { pino } from 'pino'
import { createApp } from './app'
import { loadEnv } from './config/env'
import { createPool } from './db/pool'
import { createRedis } from './db/redis'
import { createHealthRepository } from './modules/health/health.repository'

const env = loadEnv()
const logger = pino({ level: env.NODE_ENV === 'test' ? 'silent' : 'info' })
const pool = createPool(env.DATABASE_URL, logger)
const redis = createRedis(env.REDIS_URL, logger)

const app = createApp({ corsOrigin: env.CORS_ORIGIN, logger, health: createHealthRepository(pool, redis) })
const server = app.listen(env.PORT, (error) => {
  if (error) throw error
  logger.info(`API слушает порт ${env.PORT}`)
})

let stopping = false
function shutdown(signal: string) {
  if (stopping) return
  stopping = true
  logger.info({ signal }, 'остановка')
  setTimeout(() => process.exit(1), 10_000).unref()
  server.close(async () => {
    redis.disconnect()
    await pool.end()
    process.exit(0)
  })
}
process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
