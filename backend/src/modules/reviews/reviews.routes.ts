import { idSchema } from '@bozor/shared'
import { Router } from 'express'
import { z } from 'zod'
import { NotFoundError, UnauthorizedError } from '../../errors/app-error'
import type { ReviewsService } from './reviews'

const query = z.object({ cursor: idSchema.optional() })
const parseId = (value: unknown) => {
  const parsed = idSchema.safeParse(value)
  if (!parsed.success) throw new NotFoundError()
  return parsed.data
}

// Открыто всем.
export function reviewRoutes(service: ReviewsService): Router {
  const router = Router()
  router.get('/products/:id/reviews', async (req, res) => {
    res.json({ data: await service.ofProduct(parseId(req.params.id), query.parse(req.query).cursor) })
  })
  return router
}

export function adminReviewRoutes(service: ReviewsService): Router {
  const router = Router()
  router.get('/', async (req, res) => {
    res.json({ data: await service.all(query.parse(req.query).cursor) })
  })
  const set = (hidden: boolean) =>
    router[hidden ? 'post' : 'delete']('/:id/hide', async (req, res) => {
      if (!req.user) throw new UnauthorizedError()
      await service.setHidden(req.user.id, parseId(req.params.id), hidden)
      res.status(204).end()
    })
  set(true)
  set(false)
  return router
}
