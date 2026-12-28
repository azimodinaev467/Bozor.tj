import { applicationInputSchema, applicationStatusSchema, idSchema, rejectSchema } from '@bozor/shared'
import { Router, type RequestHandler } from 'express'
import { z } from 'zod'
import { AppError, NotFoundError, UnauthorizedError } from '../../errors/app-error'
import { logoUpload } from '../uploads/images'
import type { SellersRepository } from './sellers.repository'
import type { SellersService } from './sellers.service'

function readJson(value: unknown): unknown {
  try {
    return JSON.parse(String(value))
  } catch {
    throw new AppError(400, 'BAD_REQUEST', 'Неверный запрос')
  }
}

// Покупатель: своя заявка. Ни один адрес не принимает чужой id.
export function applicationRoutes(service: SellersService, repository: SellersRepository): Router {
  const router = Router()
  router.get('/mine', async (req, res) => {
    if (!req.user) throw new UnauthorizedError()
    res.json({ data: await repository.latestOf(req.user.id) })
  })
  router.post('/', logoUpload, async (req, res) => {
    if (!req.user) throw new UnauthorizedError()
    const body = req.body as { data?: unknown } | undefined
    await service.submit(req.user, applicationInputSchema.parse(readJson(body?.data)), req.file?.buffer)
    res.status(201).json({ data: await repository.latestOf(req.user.id) })
  })
  return router
}

export function sellerRoutes(repository: SellersRepository): Router {
  const router = Router()
  router.get('/shop', async (req, res) => {
    if (!req.user) throw new UnauthorizedError()
    const shop = await repository.shopOf(req.user.id)
    if (!shop) throw new NotFoundError()
    res.json({ data: shop })
  })
  return router
}

export function adminShopRoutes(repository: SellersRepository): Router {
  const router = Router()
  const query = z.object({ cursor: idSchema.optional() })
  const params = z.object({ id: idSchema })
  const set =
    (days: number): RequestHandler =>
    async (req, res) => {
      if (!req.user) throw new UnauthorizedError()
      if (!(await repository.setSubscription(params.parse(req.params).id, req.user.id, days))) throw new NotFoundError()
      res.status(204).end()
    }
  router.get('/', async (req, res) => {
    res.json({ data: await repository.listShops(query.parse(req.query).cursor) })
  })
  const block =
    (blocked: boolean): RequestHandler =>
    async (req, res) => {
      if (!req.user) throw new UnauthorizedError()
      if (!(await repository.setBlocked(params.parse(req.params).id, req.user.id, blocked))) throw new NotFoundError()
      res.status(204).end()
    }
  router.post('/:id/block', block(true))
  router.delete('/:id/block', block(false))
  router.post('/:id/subscription', set(30))
  router.delete('/:id/subscription', set(0))
  return router
}

export function adminApplicationRoutes(service: SellersService, repository: SellersRepository): Router {
  const router = Router()
  const query = z.object({ status: applicationStatusSchema.default('pending'), cursor: idSchema.optional() })
  const params = z.object({ id: idSchema })
  router.get('/', async (req, res) => {
    const { status, cursor } = query.parse(req.query)
    res.json({ data: await repository.list(status, cursor) })
  })
  router.post('/:id/approve', async (req, res) => {
    if (!req.user) throw new UnauthorizedError()
    await service.review(params.parse(req.params).id, req.user.id, null)
    res.status(204).end()
  })
  router.post('/:id/reject', async (req, res) => {
    if (!req.user) throw new UnauthorizedError()
    const { reason } = rejectSchema.parse(req.body)
    await service.review(params.parse(req.params).id, req.user.id, reason)
    res.status(204).end()
  })
  return router
}
