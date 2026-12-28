import { Router, type RequestHandler } from 'express'
import type pg from 'pg'
import { NotFoundError } from '../../errors/app-error'

const FILE_NAME = /^[0-9a-f-]{36}\.(webp|mp4|mov|webm)$/

// Отзыв виден всем, пока администратор его не скрыл. Файлы жалоб и чатов — только участникам и администратору.
export function mediaRoutes(deps: { pool: pg.Pool; directory: string; auth: RequestHandler }): Router {
  const router = Router()
  router.get('/:file', async (req, res, next) => {
    const { file } = req.params
    if (!FILE_NAME.test(file)) throw new NotFoundError()
    const { rows } = await deps.pool.query<{ open: boolean; author: string | null; owner: string | null }>(
      `SELECT rv.id IS NOT NULL AND rv.hidden_at IS NULL AS open, COALESCE(rv.user_id, c.author_id, cv.user_id) AS author,
              COALESCE(s.owner_id, cs.owner_id) AS owner
       FROM attachments a
       LEFT JOIN reviews rv ON rv.id = a.review_id
       LEFT JOIN reports c ON c.id = a.report_id
       LEFT JOIN orders o ON o.id = c.order_id
       LEFT JOIN shops s ON s.id = o.shop_id
       LEFT JOIN messages m ON m.id = a.message_id
       LEFT JOIN conversations cv ON cv.id = m.conversation_id
       LEFT JOIN shops cs ON cs.id = cv.shop_id
       WHERE a.file = $1`,
      [file],
    )
    const found = rows[0]
    if (!found) throw new NotFoundError()
    if (!found.open) {
      try {
        await deps.auth(req, res, () => undefined)
      } catch {
        // Гостю и постороннему отвечаем одинаково: такого файла нет.
      }
      const user = req.user
      if (!user || !(user.roles.includes('admin') || user.id === found.author || user.id === found.owner)) throw new NotFoundError()
    }
    res.sendFile(
      file,
      { root: deps.directory, headers: { 'Cache-Control': found.open ? 'public, max-age=300' : 'private, no-cache' } },
      (error) => {
        if (error && !res.headersSent) next(new NotFoundError())
      },
    )
  })
  return router
}
