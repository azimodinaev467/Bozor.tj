import { randomBytes } from 'node:crypto'
import { loginCodeSchema, loginSchema, loginTotpSchema, registerSchema, resetPasswordSchema, sendCodeSchema } from '@bozor/shared'
import { type CookieOptions, type Request, type Response, Router, type RequestHandler } from 'express'
import { CODE_TTL_SECONDS, RESEND_SECONDS, toUser, type AuthService, type Visitor } from './auth.service'
import type { BotCheck } from './bot-check'
import { DEVICE_SECONDS } from './devices'
import type { Notifier } from '../chat/realtime'
import { sessionToken } from './auth.middleware'
import { ADMIN_SESSION_SECONDS, SESSION_SECONDS, type Sessions } from './sessions'

export function authRoutes(deps: {
  service: AuthService
  botCheck: BotCheck
  sessions: Sessions
  auth: RequestHandler
  cookieName: string
  secureCookie: boolean
  realtime: Notifier
  forgetDevices: (userId: string) => Promise<void>
}): Router {
  const { service, sessions, auth, cookieName } = deps
  const router = Router()
  const cookie: CookieOptions = { httpOnly: true, sameSite: 'lax', secure: deps.secureCookie, path: '/' }
  const prefix = deps.secureCookie ? '__Host-' : ''
  const signIn = (res: Response, token: string, admin: boolean) =>
    res.cookie(cookieName, token, { ...cookie, maxAge: (admin ? ADMIN_SESSION_SECONDS : SESSION_SECONDS) * 1000 })
  const rememberDevice = (res: Response, device: string) => res.cookie(`${prefix}dev`, device, { ...cookie, maxAge: DEVICE_SECONDS * 1000 })

  // Метка браузера: код из SMS принимается только там, где его запросили.
  const visitor = (req: Request, res: Response): Visitor => {
    const sent = sessionToken(req, `${prefix}flow`)
    const flow = sent && /^[\w-]{43}$/.test(sent) ? sent : randomBytes(32).toString('base64url')
    res.cookie(`${prefix}flow`, flow, { ...cookie, maxAge: CODE_TTL_SECONDS * 1000 })
    return { ip: req.ip ?? 'unknown', device: sessionToken(req, `${prefix}dev`), flow }
  }

  const signedIn = async (req: Request, res: Response, result: { token: string; device: string; admin: boolean }) => {
    const previous = sessionToken(req, cookieName)
    if (previous) await end(previous)
    signIn(res, result.token, result.admin)
    return rememberDevice(res, result.device)
  }

  // Вход либо завершён, либо нужен ещё один код.
  const answer = async (req: Request, res: Response, result: Awaited<ReturnType<AuthService['login']>>) => {
    if ('step' in result) res.status(202).json({ data: result })
    else (await signedIn(req, res, result)).json({ data: result.user })
  }

  const end = async (token: string) => {
    await sessions.destroy(token)
    deps.realtime.disconnect({ token })
  }

  const signedOutEverywhere = async (userId: string) => {
    deps.realtime.disconnect({ userId })
    await deps.forgetDevices(userId)
  }

  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store')
    next()
  })
  router.post('/sms/challenge', (_req, res) => {
    res.json({ data: deps.botCheck.issue() })
  })
  router.post('/sms', async (req, res) => {
    const { phone, purpose, challenge, nonce } = sendCodeSchema.parse(req.body)
    await deps.botCheck.verify(challenge, nonce)
    await service.sendCode(phone, purpose, visitor(req, res))
    res.json({ data: { retryAfter: RESEND_SECONDS } })
  })
  router.post('/register', async (req, res) => {
    const result = await service.register(registerSchema.parse(req.body), visitor(req, res))
    ;(await signedIn(req, res, result)).status(201).json({ data: result.user })
  })
  router.post('/login', async (req, res) => {
    const { phone, password } = loginSchema.parse(req.body)
    await answer(req, res, await service.login(phone, password, visitor(req, res)))
  })
  router.post('/login/code', async (req, res) => {
    const { code } = loginCodeSchema.parse(req.body)
    await answer(req, res, await service.loginByCode(code, visitor(req, res)))
  })
  router.post('/login/totp', async (req, res) => {
    const { code } = loginTotpSchema.parse(req.body)
    await answer(req, res, await service.loginByTotp(code, visitor(req, res)))
  })
  router.post('/logout', async (req, res) => {
    const token = sessionToken(req, cookieName)
    if (token) await end(token)
    res.clearCookie(cookieName, cookie).status(204).end()
  })
  // Потерянный телефон или чужой компьютер: закрывает все входы и уведомления на них.
  router.post('/logout-all', auth, async (req, res) => {
    const userId = req.user?.id as string
    await sessions.destroyAll(userId)
    await signedOutEverywhere(userId)
    await service.forgetDevices(userId)
    res.clearCookie(cookieName, cookie).status(204).end()
  })
  router.post('/reset-password', async (req, res) => {
    const { userId, device } = await service.resetPassword(resetPasswordSchema.parse(req.body), visitor(req, res))
    await signedOutEverywhere(userId)
    rememberDevice(res, device).status(204).end()
  })
  router.get('/me', auth, (req, res) => {
    res.json({ data: req.user && toUser(req.user) })
  })
  return router
}
