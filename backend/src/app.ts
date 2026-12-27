import cookieParser from 'cookie-parser'
import cors from 'cors'
import express, { Router } from 'express'
import helmet from 'helmet'
import type { Redis } from 'ioredis'
import type pg from 'pg'
import type { Logger } from 'pino'
import { pinoHttp } from 'pino-http'
import { requireSameOrigin } from './http/csrf'
import { errorHandler, notFound } from './http/error-handler'
import { createRateLimiter } from './http/rate-limit'
import { requireAuth, requireRole } from './modules/auth/auth.middleware'
import { createAuthRepository } from './modules/auth/auth.repository'
import { authRoutes } from './modules/auth/auth.routes'
import { createAuthService } from './modules/auth/auth.service'
import { createSessions } from './modules/auth/sessions'
import { createHealthRepository, type HealthRepository } from './modules/health/health.repository'
import { healthRoutes } from './modules/health/health.routes'
import type { SmsSender } from './modules/sms/sms.sender'

export interface AppDeps {
  pool: pg.Pool
  redis: Redis
  sms: SmsSender
  logger: Logger
  corsOrigin: string
  codeSecret: string
  production: boolean
  trustProxy?: string
  health?: HealthRepository
}

export function createApp(deps: AppDeps) {
  const { pool, redis, logger } = deps
  const repository = createAuthRepository(pool)
  const sessions = createSessions(redis)
  const service = createAuthService({
    repository,
    sessions,
    logger,
    sms: deps.sms,
    codeSecret: deps.codeSecret,
    limiter: createRateLimiter(redis),
  })
  const cookieName = deps.production ? '__Host-sid' : 'sid'
  const auth = requireAuth({ repository, sessions, cookieName })
  const health = deps.health ?? createHealthRepository(pool, redis)

  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', deps.trustProxy ?? false)
  app.use(
    pinoHttp({
      logger,
      // Cookie, тело и строка запроса в логи не попадают.
      serializers: {
        req: (req: { id: unknown; method: string; url: string }) => ({ id: req.id, method: req.method, url: req.url.split('?')[0] }),
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
      },
    }),
  )
  app.use(helmet())
  app.use(cors({ origin: deps.corsOrigin, credentials: true }))
  app.use('/health', healthRoutes(health))
  app.use('/api/v1/health', healthRoutes(health))

  app.use(requireSameOrigin(deps.corsOrigin))
  app.use(express.json({ limit: '100kb' }))
  app.use(cookieParser())
  app.use('/api/v1/auth', authRoutes({ service, sessions, auth, cookieName, secureCookie: deps.production }))

  // Всё под этими путями закрыто по роли, в том числе маршруты будущих этапов.
  app.use('/api/v1/seller', auth, requireRole('seller'), Router())
  app.use('/api/v1/admin', auth, requireRole('admin'), Router())

  app.use(notFound)
  app.use(errorHandler)
  return app
}
