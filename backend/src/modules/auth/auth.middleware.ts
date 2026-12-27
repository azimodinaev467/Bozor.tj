import type { Role } from '@bozor/shared'
import type { Request, RequestHandler } from 'express'
import { ForbiddenError, UnauthorizedError } from '../../errors/app-error'
import type { AuthRepository, UserRecord } from './auth.repository'
import type { Sessions } from './sessions'

declare module 'express-serve-static-core' {
  interface Request {
    user?: UserRecord
  }
}

export const sessionToken = (req: Request, cookieName: string): string | undefined => {
  const value: unknown = req.cookies?.[cookieName]
  return typeof value === 'string' && value ? value : undefined
}

// Пользователь и роли читаются из базы на каждом запросе: блокировка и смена роли действуют сразу.
export function requireAuth(deps: { repository: AuthRepository; sessions: Sessions; cookieName: string }): RequestHandler {
  return async (req, _res, next) => {
    const token = sessionToken(req, deps.cookieName)
    const userId = token ? await deps.sessions.userId(token) : null
    const user = userId ? await deps.repository.findById(userId) : undefined
    if (!user || user.blocked) throw new UnauthorizedError()
    req.user = user
    next()
  }
}

export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) throw new UnauthorizedError()
    if (!roles.some((role) => req.user?.roles.includes(role))) throw new ForbiddenError()
    next()
  }
}
