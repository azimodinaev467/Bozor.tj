import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import type { Logger } from 'pino'
import { pinoHttp } from 'pino-http'
import { errorHandler, notFound } from './http/error-handler'
import type { HealthRepository } from './modules/health/health.repository'
import { healthRoutes } from './modules/health/health.routes'

export interface AppDeps {
  corsOrigin: string
  logger: Logger
  health: HealthRepository
}

export function createApp({ corsOrigin, logger, health }: AppDeps) {
  const app = express()
  app.disable('x-powered-by')
  app.use(
    pinoHttp({
      logger,
      // Cookie, токены и строка запроса в логи не попадают.
      serializers: {
        req: (req: { id: unknown; method: string; url: string }) => ({ id: req.id, method: req.method, url: req.url.split('?')[0] }),
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
      },
    }),
  )
  app.use(helmet())
  app.use(cors({ origin: corsOrigin, credentials: true }))
  app.use(express.json({ limit: '100kb' }))

  app.use('/health', healthRoutes(health))
  app.use('/api/v1/health', healthRoutes(health))

  app.use(notFound)
  app.use(errorHandler)
  return app
}
