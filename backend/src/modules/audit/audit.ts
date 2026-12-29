import { idSchema, type AuditEntry } from '@bozor/shared'
import { Router, type RequestHandler } from 'express'
import type pg from 'pg'
import type { Logger } from 'pino'
import { z } from 'zod'

const PAGE = 50
const QUIET = new Set(['GET', 'HEAD', 'OPTIONS'])

// Каждое действие администратора, где бы оно ни выполнялось. Тела запросов не пишутся: в них личные данные.
export function auditAdmin(pool: pg.Pool, logger: Logger): RequestHandler {
  return (req, res, next) => {
    res.on('finish', () => {
      const path = req.originalUrl.split('?')[0] as string
      // Отметки «прочитано» — не действия.
      if (!req.adminId || QUIET.has(req.method) || path.endsWith('/read')) return
      pool
        .query("INSERT INTO audit_log (actor_id, action, entity, entity_id, details) VALUES ($1, 'admin.request', 'http', $2, $3)", [
          req.adminId,
          path,
          { method: req.method, status: res.statusCode, ip: req.ip },
        ])
        .catch((error: unknown) => logger.error({ err: error, path }, 'действие администратора не записано в журнал'))
    })
    next()
  }
}

export function auditRoutes(pool: pg.Pool): Router {
  const router = Router()
  const query = z.object({ cursor: idSchema.optional() })
  router.get('/', async (req, res) => {
    const { cursor } = query.parse(req.query)
    const { rows } = await pool.query<Omit<AuditEntry, 'createdAt'> & { createdAt: Date }>(
      `SELECT a.id, a.action, a.entity, a.entity_id AS "entityId", a.details, a.created_at AS "createdAt",
              u.name AS actor, u.phone
       FROM audit_log a LEFT JOIN users u ON u.id = a.actor_id
       WHERE $1::bigint IS NULL OR a.id < $1 ORDER BY a.id DESC LIMIT $2`,
      [cursor ?? null, PAGE + 1],
    )
    const items = rows.slice(0, PAGE).map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }))
    res.json({ data: { items, nextCursor: rows.length > PAGE ? (items.at(-1)?.id ?? null) : null } })
  })
  return router
}
