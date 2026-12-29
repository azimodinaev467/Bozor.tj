import { resolve } from 'node:path'
import { pino } from 'pino'
import { createApp, createOrderServices } from './app'
import { every } from './jobs'
import { loadEnv } from './config/env'
import { createAlerts } from './modules/alerts/alerts'
import { createUploadCleanup } from './modules/uploads/cleanup'
import { createPool } from './db/pool'
import { createRedis } from './db/redis'
import { createRealtime } from './modules/chat/realtime'
import { createWebPushSender } from './modules/push/push.sender'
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

const push =
  env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT
    ? createWebPushSender({ publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY, subject: env.VAPID_SUBJECT })
    : null

const realtime = createRealtime({ pool, redis, logger, corsOrigin: env.CORS_ORIGIN, production: env.NODE_ENV === 'production' })

const deps = {
  realtime,
  pool,
  redis,
  sms,
  logger,
  corsOrigin: env.CORS_ORIGIN,
  codeSecret: env.CODE_SECRET,
  production: env.NODE_ENV === 'production',
  trustProxy: env.TRUST_PROXY,
  smsDailyLimit: env.SMS_DAILY_LIMIT,
  smsPowBits: env.SMS_POW_BITS,
  testPayments: env.TEST_PAYMENTS,
  uploadDir: resolve(env.UPLOAD_DIR),
  uploadMinFreeMb: env.UPLOAD_MIN_FREE_MB,
  push,
}
const app = createApp(deps)
const server = app.listen(env.PORT, env.HOST, (error) => {
  if (error) throw error
  logger.info(`API слушает ${env.HOST}:${env.PORT}`)
})

realtime.attach(server)

// Видео до 50 МБ на медленной сети грузится дольше пяти минут по умолчанию.
server.requestTimeout = 15 * 60_000

const { orders, dispatch } = createOrderServices(deps)
const alerts = createAlerts({ pool, redis, logger })
const cleanup = createUploadCleanup({ pool, uploadDir: deps.uploadDir, alerts, logger })
const jobs = [
  every(3_000, 'уведомления', dispatch, logger),
  // Просроченные резервы и заказы.
  every(60_000, 'сроки заказов', () => orders.sweep(), logger),
  every(60 * 60_000, 'уборка файлов', cleanup, logger),
]

let stopping = false
function shutdown(signal: string) {
  if (stopping) return
  stopping = true
  for (const stop of jobs) stop()
  logger.info({ signal }, 'остановка')
  setTimeout(() => process.exit(1), 10_000).unref()
  realtime.close()
  server.close(async () => {
    redis.disconnect()
    await pool.end()
    process.exit(0)
  })
}
process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
