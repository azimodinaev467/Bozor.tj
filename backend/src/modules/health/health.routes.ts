import { Router } from 'express'
import type { HealthRepository } from './health.repository'
import { getHealth } from './health.service'

export function healthRoutes(repository: HealthRepository): Router {
  const router = Router()
  router.get('/', async (_req, res) => {
    const health = await getHealth(repository)
    res.status(health.status === 'ok' ? 200 : 503).json({ data: health })
  })
  return router
}
