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
import { requireAuth, requireRole, requireSecondFactor } from './modules/auth/auth.middleware'
import { createSecondFactor } from './modules/auth/totp'
import { auditAdmin, auditRoutes } from './modules/audit/audit'
import { createAuthRepository } from './modules/auth/auth.repository'
import { authRoutes } from './modules/auth/auth.routes'
import { createAlerts } from './modules/alerts/alerts'
import { createAuthService } from './modules/auth/auth.service'
import { createBotCheck } from './modules/auth/bot-check'
import { createDevices } from './modules/auth/devices'
import { createLoginSteps } from './modules/auth/login-steps'
import { createSessions } from './modules/auth/sessions'
import { createHealthRepository, type HealthRepository } from './modules/health/health.repository'
import { healthRoutes } from './modules/health/health.routes'
import type { SmsSender } from './modules/sms/sms.sender'
import { categoryRoutes } from './modules/catalog/categories.routes'
import { createChatService } from './modules/chat/chat'
import { adminSupportRoutes, chatRoutes } from './modules/chat/chat.routes'
import type { Notifier } from './modules/chat/realtime'
import { createNotificationsRepository } from './modules/notifications/notifications.repository'
import { notificationRoutes } from './modules/notifications/notifications.routes'
import { createSellersRepository } from './modules/sellers/sellers.repository'
import { adminApplicationRoutes, adminShopRoutes, applicationRoutes, sellerRoutes } from './modules/sellers/sellers.routes'
import { createSellersService } from './modules/sellers/sellers.service'
import { createProductsRepository } from './modules/products/products.repository'
import { catalogRoutes, sellerProductRoutes } from './modules/products/products.routes'
import { createProductsService } from './modules/products/products.service'
import { createImageStorage, uploadRoutes } from './modules/uploads/images'
import { createMoneyService } from './modules/money/money'
import { adminPayoutRoutes, adminSettingsRoutes, publicRulesRoutes, sellerBalanceRoutes } from './modules/money/money.routes'
import { createComplaintsService } from './modules/orders/complaints'
import { createReviewsService } from './modules/reviews/reviews'
import { adminReviewRoutes, reviewRoutes } from './modules/reviews/reviews.routes'
import { createUploadGate } from './modules/uploads/gate'
import { receiveWithinQuota } from './modules/uploads/quota'
import { freeBytes } from './modules/uploads/space'
import { createMediaStorage } from './modules/uploads/media'
import { mediaRoutes } from './modules/uploads/media.routes'
import { createSavedRepository } from './modules/saved/saved.repository'
import { avatarRoutes } from './modules/profile/profile.routes'
import { createProfileService } from './modules/profile/profile.service'
import { createDispatcher } from './modules/notifications/dispatcher'
import {
  adminComplaintRoutes,
  adminOrderRoutes,
  checkoutRoutes,
  orderRoutes,
  sellerDeliveryRoutes,
  sellerOrderRoutes,
} from './modules/orders/orders.routes'
import { createOrdersRepository } from './modules/orders/orders.repository'
import { createOrdersService } from './modules/orders/orders.service'
import { createReceipts } from './modules/orders/receipts'
import type { PaymentProvider } from './modules/payments/payment.provider'
import { createTestProvider } from './modules/payments/test.provider'
import { createPushRepository } from './modules/push/push.repository'
import { pushRoutes } from './modules/push/push.routes'
import type { PushSender } from './modules/push/push.sender'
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
  // Меньше этого свободного места файлы не принимаются.
  uploadMinFreeMb?: number
  freeBytes?: () => Promise<number>
  trustProxy?: string
  smsDailyLimit?: number
  // Сложность задачи перед отправкой SMS; 0 выключает проверку.
  smsPowBits?: number
  testPayments?: boolean
  health?: HealthRepository
  push?: PushSender | null
  // Мгновенные события чата. Без него чат работает обычными запросами.
  realtime?: Notifier
}

// Заказы и отправка уведомлений нужны и запросам, и фоновым задачам.
export function createOrderServices(deps: AppDeps) {
  const { pool, logger } = deps
  // Тестовая оплата не может включиться в production; SmartPay подключается после получения документации.
  const repository = createOrdersRepository(pool)
  const provider: PaymentProvider | null = deps.testPayments && !deps.production ? createTestProvider() : null
  const orders = createOrdersService({
    pool,
    logger,
    provider,
    repository,
    receipts: createReceipts(deps.codeSecret),
    limiter: createRateLimiter(deps.redis),
  })
  const subscriptions = createPushRepository(pool)
  const dispatch = createDispatcher({
    pool,
    subscriptions,
    push: deps.push ?? null,
    sms: deps.sms,
    siteUrl: deps.corsOrigin,
    logger,
  })
  const media = createMediaStorage(deps.uploadDir)
  const limiter = createRateLimiter(deps.redis)
  const complaints = createComplaintsService({ pool, orders: repository, media, limiter, refunds: orders.processRefunds })
  const reviews = createReviewsService({ pool, orders: repository, media, limiter })
  return { orders, complaints, reviews, media, dispatch, subscriptions, testPayments: provider?.test ?? false }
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
  const alerts = createAlerts({ pool, redis, logger })
  const service = createAuthService({
    alerts,
    repository,
    sessions,
    logger,
    devices: createDevices(pool),
    steps: createLoginSteps(redis),
    totpSteps: createLoginSteps(redis, 'totp-step'),
    secondFactor: createSecondFactor(pool, deps.codeSecret),
    async journal(userId, action, details) {
      await pool.query(
        "INSERT INTO audit_log (actor_id, action, entity, entity_id, details) VALUES ($1::bigint, $2, 'user', $1::text, $3)",
        [userId, action, details],
      )
    },
    async notifyAdmins(text) {
      await pool.query(
        `INSERT INTO notifications (user_id, type, payload) SELECT user_id, 'admin.login', $1 FROM user_roles WHERE role = 'admin'`,
        [{ shopName: '', reason: text }],
      )
    },
    sms: deps.sms,
    codeSecret: deps.codeSecret,
    limiter,
    smsDailyLimit: deps.smsDailyLimit,
  })
  const cookieName = deps.production ? '__Host-sid' : 'sid'
  const realtime: Notifier = deps.realtime ?? { send: () => {}, disconnect: () => {} }
  const auth = requireAuth({ repository, sessions, cookieName, production: deps.production })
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
  app.use(auditAdmin(pool, logger))
  app.use(
    '/api/v1/auth',
    authRoutes({
      service,
      botCheck: createBotCheck({ redis, secret: deps.codeSecret, bits: deps.smsPowBits ?? 16 }),
      sessions,
      auth,
      cookieName,
      secureCookie: deps.production,
      realtime,
      forgetDevices: createPushRepository(pool).removeAll,
    }),
  )

  const { orders, complaints, reviews, media, subscriptions, testPayments } = createOrderServices(deps)
  const money = createMoneyService(pool)
  const chat = createChatService({ pool, media, limiter, notifier: realtime })

  // Всё под этими путями закрыто по роли, в том числе маршруты будущих этапов.
  const seller = Router()
  seller.use('/orders', sellerOrderRoutes(orders))
  seller.use('/delivery', sellerDeliveryRoutes(orders))
  seller.use('/balance', sellerBalanceRoutes(money))
  const gate = createUploadGate({
    limiter,
    alerts,
    free: deps.freeBytes ?? (() => freeBytes(deps.uploadDir)),
    minFreeBytes: (deps.uploadMinFreeMb ?? 2048) * 1024 * 1024,
  })
  seller.use('/products', gate(), sellerProductRoutes(productsService, products))
  seller.use(sellerRoutes(sellers))
  app.use('/api/v1/seller', auth, requireRole('seller'), seller)
  const admin = Router()
  admin.use('/audit', auditRoutes(pool))
  admin.use('/applications', adminApplicationRoutes(sellersService, sellers))
  admin.use('/shops', adminShopRoutes(sellers))
  admin.use('/orders', adminOrderRoutes(orders))
  admin.use('/complaints', adminComplaintRoutes(complaints))
  admin.use('/reviews', adminReviewRoutes(reviews))
  admin.use('/payouts', adminPayoutRoutes(money))
  admin.use('/settings', adminSettingsRoutes(money))
  admin.use('/support', adminSupportRoutes(chat))
  app.use('/api/v1/admin', auth, requireSecondFactor, requireRole('admin'), admin)

  // Только для вошедших.
  app.use(['/api/v1/cart', '/api/v1/me/favorites', '/api/v1/checkout', '/api/v1/orders', '/api/v1/conversations'], auth)
  const saved = createSavedRepository(pool)
  app.use('/api/v1/cart', cartRoutes(saved))
  app.use('/api/v1/me/favorites', favoriteRoutes(saved))
  app.use('/api/v1/me/avatar', auth, gate(), avatarRoutes(createProfileService({ repository, images, limiter })))

  app.use('/api/v1/checkout', checkoutRoutes(orders, testPayments))
  const withinQuota = receiveWithinQuota(pool, media)
  app.use('/api/v1/orders', orderRoutes(orders, complaints, reviews, gate, withinQuota, media.receive))
  app.use('/api/v1/conversations', chatRoutes(chat, gate, withinQuota))
  app.use('/api/v1/me/push', auth, pushRoutes({ repository: subscriptions, sender: deps.push ?? null, limiter }))

  app.use('/api/v1/categories', categoryRoutes(pool))
  app.use('/api/v1/rules', publicRulesRoutes(money))
  app.use('/api/v1/media', mediaRoutes({ pool, directory: media.directory, auth }))
  app.use('/api/v1', reviewRoutes(reviews))
  app.use('/api/v1', catalogRoutes(products, limiter))
  app.use('/api/v1/uploads', uploadRoutes(deps.uploadDir))
  app.use('/api/v1/seller-applications', auth, gate(), applicationRoutes(sellersService, sellers))
  app.use('/api/v1/me/notifications', auth, notificationRoutes(createNotificationsRepository(pool)))

  app.use(notFound)
  app.use(errorHandler)
  return app
}
