import { idSchema, payoutSchema, settingsSchema } from '@bozor/shared'
import { Router, type Request } from 'express'
import { z } from 'zod'
import { NotFoundError, UnauthorizedError } from '../../errors/app-error'
import type { MoneyService } from './money'

const userId = (req: Request) => {
  if (!req.user) throw new UnauthorizedError()
  return req.user.id
}

export function publicRulesRoutes(service: MoneyService): Router {
  const router = Router()
  // Сроки для страницы правил видны всем.
  router.get('/', async (_req, res) => {
    res.json({ data: await service.settings() })
  })
  return router
}

export function sellerBalanceRoutes(service: MoneyService): Router {
  const router = Router()
  router.get('/', async (req, res) => {
    res.json({ data: await service.balance(userId(req)) })
  })
  return router
}

export function adminPayoutRoutes(service: MoneyService): Router {
  const router = Router()
  router.get('/', async (req, res) => {
    res.json({ data: await service.payouts(z.object({ cursor: idSchema.optional() }).parse(req.query).cursor) })
  })
  router.post('/:id', async (req, res) => {
    const shop = idSchema.safeParse(req.params.id)
    if (!shop.success) throw new NotFoundError()
    await service.pay(userId(req), shop.data, payoutSchema.parse(req.body).amount)
    res.status(204).end()
  })
  return router
}

export function adminSettingsRoutes(service: MoneyService): Router {
  const router = Router()
  router.get('/', async (_req, res) => {
    res.json({ data: await service.settings() })
  })
  router.put('/', async (req, res) => {
    await service.saveSettings(userId(req), settingsSchema.parse(req.body))
    res.status(204).end()
  })
  return router
}
