import type { RequestHandler } from 'express'
import { AppError } from '../errors/app-error'

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS'])

// Браузер сам ставит Origin, и чужой сайт подменить его не может. Дополняет SameSite=Lax.
export function requireSameOrigin(origin: string): RequestHandler {
  const allowed = new URL(origin).origin
  return (req, _res, next) => {
    if (!SAFE.has(req.method) && req.get('origin') !== allowed) throw new AppError(403, 'CSRF', 'Запрос отклонён')
    next()
  }
}
