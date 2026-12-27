import { idSchema } from '@bozor/shared'
import { Router } from 'express'
import { z } from 'zod'
import { UnauthorizedError } from '../../errors/app-error'
import type { createNotificationsRepository } from './notifications.repository'

export function notificationRoutes(repository: ReturnType<typeof createNotificationsRepository>): Router {
  const router = Router()
  const query = z.object({ cursor: idSchema.optional() })
  router.get('/', async (req, res) => {
    if (!req.user) throw new UnauthorizedError()
    res.json({ data: await repository.list(req.user.id, query.parse(req.query).cursor) })
  })
  router.post('/read', async (req, res) => {
    if (!req.user) throw new UnauthorizedError()
    await repository.markRead(req.user.id)
    res.status(204).end()
  })
  return router
}
