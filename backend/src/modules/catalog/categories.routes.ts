import { Router } from 'express'
import type pg from 'pg'

export function categoryRoutes(pool: pg.Pool): Router {
  const router = Router()
  router.get('/', async (_req, res) => {
    const { rows } = await pool.query<{ id: string; name: string; slug: string; image: string }>(
      'SELECT id, name, slug, image FROM categories WHERE active ORDER BY sort, id',
    )
    res.json({ data: rows })
  })
  return router
}
