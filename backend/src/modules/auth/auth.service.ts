import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto'
import type { User } from '@bozor/shared'
import { hash, verify } from '@node-rs/argon2'
import type { Logger } from 'pino'
import { AppError, TooManyRequestsError } from '../../errors/app-error'
import type { RateLimiter } from '../../http/rate-limit'
import type { Alerts } from '../alerts/alerts'
import type { SmsSender } from '../sms/sms.sender'
import { logoUrl } from '../uploads/images'
import type { AuthRepository, CodePurpose, UserRecord } from './auth.repository'
import type { SecondFactor } from './totp'
import type { Devices } from './devices'
import type { LoginSteps } from './login-steps'
import { sessionId, type Sessions } from './sessions'

export const CODE_TTL_SECONDS = 5 * 60
export const CODE_ATTEMPTS = 5
export const RESEND_SECONDS = 60

const HOUR = 60 * 60
const DAY = 24 * HOUR
// Регистрация новых номеров получает не больше этой доли суточного лимита SMS:
// остальное остаётся для входа и восстановления тех, кто уже зарегистрирован.
const NEW_NUMBERS_SHARE = 0.7
const ALERT_AT = 0.7
const LOGIN_WINDOW = 15 * 60

const badCredentials = () => new AppError(401, 'BAD_CREDENTIALS', 'Неверный телефон или пароль')
const badCode = () => new AppError(400, 'BAD_CODE', 'Код неверный или устарел. Запросите новый')

// Кто спрашивает: адрес, знакомое ли это устройство и метка этого браузера для кодов.
export interface Visitor {
  ip: string
  device?: string
  flow: string
}

export const toUser = ({ id, name, phone, avatar, roles, secondFactor }: UserRecord): User => ({
  id,
  name,
  phone,
  avatar: logoUrl(avatar),
  roles,
  secondFactor,
})

export function createAuthService(deps: {
  repository: AuthRepository
  sessions: Sessions
  limiter: RateLimiter
  devices: Devices
  steps: LoginSteps
  totpSteps: LoginSteps
  secondFactor: SecondFactor
  // Запись в журнал действий: кто из администраторов вошёл или не прошёл второй код.
  journal: (userId: string, action: string, details: object) => Promise<void>
  notifyAdmins: (text: string) => Promise<void>
  sms: SmsSender
  codeSecret: string
  logger: Logger
  smsDailyLimit?: number
  alerts: Alerts
}) {
  const { repository, sessions, limiter, devices, steps, totpSteps, secondFactor, sms, codeSecret, logger, smsDailyLimit = 1000 } = deps
  const hashCode = (phone: string, code: string) => createHmac('sha256', codeSecret).update(`${phone}:${code}`).digest('hex')
  // Чтобы по времени ответа нельзя было узнать, есть ли такой номер.
  const dummyHash = hash(randomUUID())

  // Списывается только тогда, когда SMS действительно уходит.
  async function spendSms(who: 'new' | 'registered') {
    if (who === 'new') await limiter.consume('sms-new', Math.floor(smsDailyLimit * NEW_NUMBERS_SHARE), DAY)
    const used = await limiter.consume('sms-total', smsDailyLimit, DAY)
    if (used >= smsDailyLimit * ALERT_AT) await deps.alerts.raise('sms', `Израсходовано ${used} из ${smsDailyLimit} SMS с кодами за сутки.`)
  }

  async function deliver(phone: string, text: string, txnId: string, cooldown = `sms-cooldown:${phone}`) {
    try {
      return await sms.send({ phone, text, txnId })
    } catch (error) {
      logger.error({ reason: error instanceof Error ? error.message : 'unknown' }, 'SMS не отправлен')
      await limiter.reset(cooldown)
      throw new AppError(502, 'SMS_FAILED', 'Не удалось отправить SMS. Повторите позже')
    }
  }

  async function checkCode(phone: string, purpose: CodePurpose, code: string, flow: string): Promise<string> {
    const stored = await repository.takeAttempt(phone, purpose, sessionId(flow), CODE_ATTEMPTS)
    if (!stored || !timingSafeEqual(Buffer.from(stored.hash), Buffer.from(hashCode(phone, code)))) throw badCode()
    return stored.id
  }

  const alreadyRegistered = 'Bozor.tj: этот номер уже зарегистрирован. Войдите или восстановите пароль.'
  const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0')
  const codeText = (code: string) => `Bozor.tj: ваш код ${code}. Никому его не сообщайте.`
  const logFailure = (message: string) => (error: unknown) =>
    logger.error({ reason: error instanceof Error ? error.message : 'unknown' }, message)

  async function sendNewCode(phone: string, purpose: CodePurpose, flow: string, cooldown?: string, text = codeText) {
    const code = newCode()
    const txnId = randomUUID()
    const codeId = await repository.saveCode({
      phone,
      purpose,
      hash: hashCode(phone, code),
      txnId,
      ttlSeconds: CODE_TTL_SECONDS,
      requester: sessionId(flow),
    })
    try {
      const { msgId } = await deliver(phone, text(code), txnId, cooldown)
      if (msgId) await repository.setMessageId(codeId, msgId)
    } catch (error) {
      await repository.deleteCode(codeId)
      throw error
    }
  }

  const who = (user: UserRecord) => `${user.name} (+992•••••${user.phone.slice(-4)})`

  // Вход выполнен: сессия и знакомое устройство на следующий раз.
  // О каждом входе администратора остаётся запись, и о нём узнают все администраторы.
  const signIn = async (user: UserRecord, { ip, device }: Visitor, mfa = false) => {
    const admin = user.roles.includes('admin')
    const token = await sessions.create(user.id, admin ? { mfa } : undefined)
    if (admin) {
      await deps.journal(user.id, 'admin.login', { ip, mfa })
      await deps.notifyAdmins(`${who(user)}, адрес ${ip}`)
    }
    return { user: toUser(user), token, admin, device: await devices.remember(user.id, device) }
  }

  // Пароль (или SMS) подтверждён. Администратору со вторым кодом этого мало.
  async function finish(user: UserRecord, visitor: Visitor) {
    if (!user.totp || !user.roles.includes('admin')) return signIn(user, visitor)
    await totpSteps.put(visitor.flow, { phone: user.phone, userId: user.id, hash: '' })
    return { step: 'totp' as const }
  }

  // Лимиты номера исчерпаны, а это незнакомое устройство. Ответ один и тот же, верен пароль или нет,
  // поэтому подбирать пароль это не помогает. SMS уходит только при верном пароле.
  async function stepUp(phone: string, user: UserRecord | undefined, passwordOk: boolean, flow: string) {
    const send =
      user &&
      passwordOk &&
      !user.blocked &&
      (await limiter.allow(`sms-stepup-cooldown:${phone}`, 1, RESEND_SECONDS)) &&
      (await limiter.allow(`sms-stepup:${phone}`, 5, HOUR)) &&
      (await limiter.allow(`sms-stepup-day:${phone}`, 10, DAY)) &&
      (await spendSms('registered').then(
        () => true,
        () => false,
      ))
    if (send) {
      const code = newCode()
      await steps.put(flow, { phone, userId: user.id, hash: hashCode(phone, code) })
      void deliver(phone, codeText(code), randomUUID(), `sms-stepup-cooldown:${phone}`).catch(logFailure('код входа не отправлен'))
    } else if (!(await steps.has(flow, phone))) {
      await steps.put(flow, { phone, userId: '', hash: hashCode(phone, newCode()) })
    }
    return { step: 'code' as const }
  }

  return {
    // Ответ одинаковый, есть номер в базе или нет.
    async sendCode(phone: string, purpose: CodePurpose, { ip, device, flow }: Visitor): Promise<void> {
      // Хозяин со своего устройства восстанавливает пароль, даже если лимиты номера израсходовал кто-то другой.
      if (purpose === 'reset_password' && device && (await devices.knows(device, phone))) {
        const cooldown = `sms-device-cooldown:${phone}`
        await limiter.consume(cooldown, 1, RESEND_SECONDS)
        await limiter.consume(`sms-device:${phone}`, 5, HOUR)
        await spendSms('registered')
        void sendNewCode(phone, purpose, flow, cooldown).catch(logFailure('код сброса не отправлен'))
        return
      }
      // Сначала то, что привязано к адресу: отклонённый здесь не расходует лимиты самого номера.
      await limiter.consume(`sms-ip:${ip}`, 20, HOUR)
      await limiter.consume(`sms-pair:${ip}:${phone}`, 5, HOUR)
      await limiter.consume(`sms-cooldown:${phone}`, 1, RESEND_SECONDS)
      // Общие на номер: чтобы с многих адресов нельзя было засыпать человека SMS.
      await limiter.consume(`sms-hour:${phone}`, 10, HOUR)
      await limiter.consume(`sms-day:${phone}`, 20, DAY)

      // Сброс пароля: ответ не ждёт ни поиска номера, ни SMS, поэтому по времени ответа
      // нельзя узнать, есть ли такой номер. Неудачная отправка только пишется в лог.
      if (purpose === 'reset_password') {
        // Отказ по общему лимиту одинаков для любого номера, а расходуется он, только если SMS уходит.
        if ((await limiter.used('sms-total')) >= smsDailyLimit) throw new TooManyRequestsError(HOUR)
        void (async () => {
          if (!(await repository.findByPhone(phone))) return
          await spendSms('registered')
          await sendNewCode(phone, purpose, flow)
        })().catch(logFailure('код сброса не отправлен'))
        return
      }
      await spendSms('new')
      // Занятый и свободный номер проходят одни и те же шаги, поэтому по времени ответа их не различить.
      // Владельцу занятого номера вместо кода приходит подсказка, а сохранённый код никто не узнает.
      const taken = await repository.findByPhone(phone)
      await sendNewCode(phone, purpose, flow, undefined, taken ? () => alreadyRegistered : codeText)
    },

    async register(input: { name: string; phone: string; password: string; code: string }, visitor: Visitor) {
      const codeId = await checkCode(input.phone, 'register', input.code, visitor.flow)
      const userId = await repository.createBuyer(codeId, {
        name: input.name,
        phone: input.phone,
        passwordHash: await hash(input.password),
      })
      const user = userId ? await repository.findById(userId) : undefined
      if (!user) throw badCode()
      return signIn(user, visitor)
    },

    async login(phone: string, password: string, visitor: Visitor) {
      const { ip, device, flow } = visitor
      // Знакомое устройство считается отдельно: чужие попытки его не закрывают.
      const known = Boolean(device) && (await devices.knows(device as string, phone))
      let limited = false
      if (known) {
        await limiter.consume(`login-device:${sessionId(device as string)}:${phone}`, 10, LOGIN_WINDOW)
      } else {
        await limiter.consume(`login-ip:${ip}`, 100, LOGIN_WINDOW)
        // 10 неудач с адреса на номер и 50 на номер со всех адресов. Дальше одного пароля мало.
        limited = !(
          (await limiter.allow(`login-pair:${ip}:${phone}`, 10, LOGIN_WINDOW)) &&
          (await limiter.allow(`login-phone:${phone}`, 50, LOGIN_WINDOW))
        )
      }
      const user = await repository.findByPhone(phone)
      const matches = await verify(user?.passwordHash ?? (await dummyHash), password)
      if (limited) return stepUp(phone, user, matches, flow)
      if (!user || !matches) throw badCredentials()
      if (user.blocked) throw new AppError(403, 'BLOCKED', 'Аккаунт заблокирован. Напишите в поддержку')
      if (known) {
        await limiter.reset(`login-device:${sessionId(device as string)}:${phone}`)
      } else {
        await limiter.refund(`login-ip:${ip}`)
        await limiter.reset(`login-pair:${ip}:${phone}`)
        await limiter.refund(`login-phone:${phone}`)
      }
      return finish(user, visitor)
    },

    async loginByCode(code: string, visitor: Visitor) {
      const { flow } = visitor
      const step = await steps.attempt(flow)
      const badStep = () => new AppError(400, 'BAD_CODE', 'Код неверный или устарел. Войдите ещё раз')
      if (!step || step.attempts > CODE_ATTEMPTS) throw badStep()
      const user = step.userId ? await repository.findById(step.userId) : undefined
      const expected = Buffer.from(step.hash)
      const given = Buffer.from(user ? hashCode(user.phone, code) : hashCode('', code))
      if (!user || user.blocked || !timingSafeEqual(expected, given) || !(await steps.finish(flow))) throw badStep()
      return finish(user, visitor)
    },

    async loginByTotp(code: string, visitor: Visitor) {
      const badStep = () => new AppError(400, 'BAD_CODE', 'Код неверный или устарел. Введите новый или войдите заново')
      const step = await totpSteps.attempt(visitor.flow)
      if (!step || step.attempts > CODE_ATTEMPTS) throw badStep()
      const user = await repository.findById(step.userId)
      if (!user || user.blocked) throw badStep()
      // Подбор шести цифр: не больше 10 попыток за 15 минут и 30 за сутки на человека.
      await limiter.consume(`totp:${user.id}`, 10, LOGIN_WINDOW)
      await limiter.consume(`totp-day:${user.id}`, 30, DAY)
      if (!(await secondFactor.check(user.id, code))) {
        await deps.journal(user.id, 'admin.totp_failed', { ip: visitor.ip })
        await deps.alerts.raise(`totp:${user.id}`, `Неверный второй код при входе ${who(user)}. Если это не вы, смените пароль.`)
        throw badStep()
      }
      if (!(await totpSteps.finish(visitor.flow))) throw badStep()
      return signIn(user, visitor, true)
    },

    forgetDevices: (userId: string) => devices.forget(userId),

    // Пароль меняется, но входа это не даёт: администратору всё равно нужен второй код.
    async resetPassword(input: { phone: string; password: string; code: string }, { ip, device, flow }: Visitor) {
      const codeId = await checkCode(input.phone, 'reset_password', input.code, flow)
      const user = await repository.findByPhone(input.phone)
      if (!user || !(await repository.changePassword(codeId, user.id, await hash(input.password)))) throw badCode()
      await sessions.destroyAll(user.id)
      // Хозяин подтвердил номер: прежние неудачи больше не мешают ему войти.
      await limiter.reset(`login-pair:${ip}:${input.phone}`)
      await limiter.reset(`login-phone:${input.phone}`)
      // Пароль сменён: прежние устройства больше не знакомые, это становится знакомым.
      await devices.forget(user.id)
      return { userId: user.id, device: await devices.remember(user.id, device) }
    },
  }
}
export type AuthService = ReturnType<typeof createAuthService>
