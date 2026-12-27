import { resolve } from 'node:path'
import { pino } from 'pino'
import { createApp } from './app'
import { loadEnv } from './config/env'
import { createPool } from './db/pool'
import { createRedis } from './db/redis'
import { createOsonSmsSender } from './modules/sms/osonsms.sender'
import { createConsoleSender } from './modules/sms/sms.sender'

const env = loadEnv()
const logger = pino({ level: env.NODE_ENV === 'test' ? 'silent' : 'info' })
const pool = createPool(env.DATABASE_URL, logger)
const redis = createRedis(env.REDIS_URL, logger)

// Схема env гарантирует: в production все три значения заданы.
const sms =
  env.OSONSMS_LOGIN && env.OSONSMS_TOKEN && env.OSONSMS_SENDER
    ? createOsonSmsSender({ login: env.OSONSMS_LOGIN, token: env.OSONSMS_TOKEN, from: env.OSONSMS_SENDER })
    : createConsoleSender(logger)

const app = createApp({
  pool,
  redis,
  sms,
  logger,
  corsOrigin: env.CORS_ORIGIN,
  codeSecret: env.CODE_SECRET,
  production: env.NODE_ENV === 'production',
  trustProxy: env.TRUST_PROXY,
  uploadDir: resolve(env.UPLOAD_DIR),
})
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
