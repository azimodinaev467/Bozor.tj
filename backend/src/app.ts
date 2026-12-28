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
import { categoryRoutes } from './modules/catalog/categories.routes'
import { createNotificationsRepository } from './modules/notifications/notifications.repository'
import { notificationRoutes } from './modules/notifications/notifications.routes'
import { createSellersRepository } from './modules/sellers/sellers.repository'
import { adminApplicationRoutes, adminShopRoutes, applicationRoutes, sellerRoutes } from './modules/sellers/sellers.routes'
import { createSellersService } from './modules/sellers/sellers.service'
import { createProductsRepository } from './modules/products/products.repository'
import { catalogRoutes, sellerProductRoutes } from './modules/products/products.routes'
import { createProductsService } from './modules/products/products.service'
import { createImageStorage, uploadRoutes } from './modules/uploads/images'
import { createSavedRepository } from './modules/saved/saved.repository'
import { avatarRoutes } from './modules/profile/profile.routes'
import { createProfileService } from './modules/profile/profile.service'
import { cartRoutes, favoriteRoutes } from './modules/saved/saved.routes'

export interface AppDeps {
  pool: pg.Pool
  redis: Redis
  sms: SmsSender
  logger: Logger
  corsOrigin: string
  codeSecret: string
  production: boolean
  uploadDir: string
  trustProxy?: string
  health?: HealthRepository
}

export function createApp(deps: AppDeps) {
  const { pool, redis, logger } = deps
  const repository = createAuthRepository(pool)
  const sessions = createSessions(redis)
  const limiter = createRateLimiter(redis)
  const sellers = createSellersRepository(pool)
  const images = createImageStorage(deps.uploadDir)
  const sellersService = createSellersService({ repository: sellers, logos: images, limiter })
  const products = createProductsRepository(pool)
  const productsService = createProductsService({ repository: products, images, limiter, categoryExists: sellers.categoryExists })
  const service = createAuthService({
    repository,
    sessions,
    logger,
    sms: deps.sms,
    codeSecret: deps.codeSecret,
    limiter,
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
  const seller = Router()
  seller.use('/products', sellerProductRoutes(productsService, products))
  seller.use(sellerRoutes(sellers))
  app.use('/api/v1/seller', auth, requireRole('seller'), seller)
  const admin = Router()
  admin.use('/applications', adminApplicationRoutes(sellersService, sellers))
  admin.use('/shops', adminShopRoutes(sellers))
  app.use('/api/v1/admin', auth, requireRole('admin'), admin)

  // Только для вошедших. Заказы и чаты появятся на этапах 6 и 8, защита стоит уже сейчас.
  app.use(['/api/v1/cart', '/api/v1/me/favorites', '/api/v1/checkout', '/api/v1/orders', '/api/v1/conversations'], auth)
  const saved = createSavedRepository(pool)
  app.use('/api/v1/cart', cartRoutes(saved))
  app.use('/api/v1/me/favorites', favoriteRoutes(saved))
  app.use('/api/v1/me/avatar', auth, avatarRoutes(createProfileService({ repository, images, limiter })))

  app.use('/api/v1/categories', categoryRoutes(pool))
  app.use('/api/v1', catalogRoutes(products))
  app.use('/api/v1/uploads', uploadRoutes(deps.uploadDir))
  app.use('/api/v1/seller-applications', auth, applicationRoutes(sellersService, sellers))
  app.use('/api/v1/me/notifications', auth, notificationRoutes(createNotificationsRepository(pool)))

  app.use(notFound)
  app.use(errorHandler)
  return app
}
