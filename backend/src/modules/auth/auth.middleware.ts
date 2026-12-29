import { BACKGROUND_HEADER, type Role } from '@bozor/shared'
import type { Request, RequestHandler } from 'express'
import { AppError, ForbiddenError, UnauthorizedError } from '../../errors/app-error'
import type { AuthRepository, UserRecord } from './auth.repository'
import type { Session, Sessions } from './sessions'

declare module 'express-serve-static-core' {
  interface Request {
    user?: UserRecord
    // Действия администратора пишутся в журнал, даже если в правах отказано.
    adminId?: string
  }
}

export const sessionToken = (req: Request, cookieName: string): string | undefined => {
  const value: unknown = req.cookies?.[cookieName]
  return typeof value === 'string' && value ? value : undefined
}

// Права администратора действуют только в коротком админском входе. Если второй код включён,
// вход без него прав не даёт; в production без второго кода прав нет вовсе.
export function effectiveUser(user: UserRecord, session: Session, production: boolean): UserRecord | undefined {
  if (!user.roles.includes('admin')) return user
  // Долгий обычный вход администратору не годится: нужно войти заново.
  if (!session.admin) return undefined
  if (session.mfa || (!production && !user.totp)) return user
  return { ...user, roles: user.roles.filter((role) => role !== 'admin'), secondFactor: user.totp ? 'login' : 'setup' }
}

export interface AuthDeps {
  repository: AuthRepository
  sessions: Sessions
  cookieName: string
  production: boolean
}

// Пользователь и роли читаются из базы на каждом запросе: блокировка и смена роли действуют сразу.
export async function authenticate(deps: AuthDeps, token: string | undefined, active: boolean) {
  const session = token ? await deps.sessions.read(token, active) : null
  const found = session ? await deps.repository.findById(session.userId) : undefined
  const user = found && session && !found.blocked ? effectiveUser(found, session, deps.production) : undefined
  return user && { user, admin: Boolean(found?.roles.includes('admin')) }
}

export function requireAuth(deps: AuthDeps): RequestHandler {
  return async (req, _res, next) => {
    const signed = await authenticate(deps, sessionToken(req, deps.cookieName), req.get(BACKGROUND_HEADER) !== '1')
    if (!signed) throw new UnauthorizedError()
    req.user = signed.user
    if (signed.admin) req.adminId = signed.user.id
    next()
  }
}

// Понятный отказ вместо «Нет доступа», когда администратору не хватает второго кода.
export const requireSecondFactor: RequestHandler = (req, _res, next) => {
  if (req.adminId && !req.user?.roles.includes('admin'))
    throw new AppError(403, 'TOTP_REQUIRED', 'Нужен второй код. Включите его на сервере (npm run admin:2fa -w backend) и войдите заново')
  next()
}

export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) throw new UnauthorizedError()
    if (!roles.some((role) => req.user?.roles.includes(role))) throw new ForbiddenError()
    next()
  }
}
