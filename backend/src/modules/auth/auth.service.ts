import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto'
import type { User } from '@bozor/shared'
import { hash, verify } from '@node-rs/argon2'
import type { Logger } from 'pino'
import { AppError } from '../../errors/app-error'
import type { RateLimiter } from '../../http/rate-limit'
import type { SmsSender } from '../sms/sms.sender'
import { logoUrl } from '../uploads/images'
import type { AuthRepository, CodePurpose, UserRecord } from './auth.repository'
import type { Sessions } from './sessions'

export const CODE_TTL_SECONDS = 5 * 60
export const CODE_ATTEMPTS = 5
export const RESEND_SECONDS = 60

const HOUR = 60 * 60
const LOGIN_WINDOW = 15 * 60

const badCredentials = () => new AppError(401, 'BAD_CREDENTIALS', 'Неверный телефон или пароль')
const badCode = () => new AppError(400, 'BAD_CODE', 'Код неверный или устарел. Запросите новый')

export const toUser = ({ id, name, phone, avatar, roles }: UserRecord): User => ({ id, name, phone, avatar: logoUrl(avatar), roles })

export function createAuthService(deps: {
  repository: AuthRepository
  sessions: Sessions
  limiter: RateLimiter
  sms: SmsSender
  codeSecret: string
  logger: Logger
  smsDailyLimit?: number
}) {
  const { repository, sessions, limiter, sms, codeSecret, logger, smsDailyLimit = 1000 } = deps
  const hashCode = (phone: string, code: string) => createHmac('sha256', codeSecret).update(`${phone}:${code}`).digest('hex')
  // Чтобы по времени ответа нельзя было узнать, есть ли такой номер.
  const dummyHash = hash(randomUUID())

  async function deliver(phone: string, text: string, txnId: string) {
    try {
      return await sms.send({ phone, text, txnId })
    } catch (error) {
      logger.error({ reason: error instanceof Error ? error.message : 'unknown' }, 'SMS не отправлен')
      await limiter.reset(`sms-cooldown:${phone}`)
      throw new AppError(502, 'SMS_FAILED', 'Не удалось отправить SMS. Повторите позже')
    }
  }

  async function checkCode(phone: string, purpose: CodePurpose, code: string): Promise<string> {
    const stored = await repository.takeAttempt(phone, purpose, CODE_ATTEMPTS)
    if (!stored || !timingSafeEqual(Buffer.from(stored.hash), Buffer.from(hashCode(phone, code)))) throw badCode()
    return stored.id
  }

  async function sendNewCode(phone: string, purpose: CodePurpose) {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
    const txnId = randomUUID()
    const codeId = await repository.saveCode({ phone, purpose, hash: hashCode(phone, code), txnId, ttlSeconds: CODE_TTL_SECONDS })
    try {
      const { msgId } = await deliver(phone, `Bozor.tj: ваш код ${code}. Никому его не сообщайте.`, txnId)
      if (msgId) await repository.setMessageId(codeId, msgId)
    } catch (error) {
      await repository.deleteCode(codeId)
      throw error
    }
  }

  return {
    // Ответ одинаковый, есть номер в базе или нет.
    async sendCode(phone: string, purpose: CodePurpose, ip: string): Promise<void> {
      // Сначала то, что привязано к адресу: отклонённый здесь не расходует лимиты самого номера.
      await limiter.consume(`sms-ip:${ip}`, 20, HOUR)
      await limiter.consume(`sms-pair:${ip}:${phone}`, 5, HOUR)
      await limiter.consume(`sms-cooldown:${phone}`, 1, RESEND_SECONDS)
      // Общие на номер: чтобы с многих адресов нельзя было засыпать человека SMS.
      await limiter.consume(`sms-hour:${phone}`, 10, HOUR)
      await limiter.consume(`sms-day:${phone}`, 20, 24 * HOUR)
      // Последним: отклонённые выше запросы общий потолок не расходуют.
      await limiter.consume('sms-total', smsDailyLimit, 24 * HOUR)

      // Сброс пароля: ответ не ждёт ни поиска номера, ни SMS, поэтому по времени ответа
      // нельзя узнать, есть ли такой номер. Неудачная отправка только пишется в лог.
      if (purpose === 'reset_password') {
        void (async () => {
          if (await repository.findByPhone(phone)) await sendNewCode(phone, purpose)
        })().catch((error: unknown) =>
          logger.error({ reason: error instanceof Error ? error.message : 'unknown' }, 'код сброса не отправлен'),
        )
        return
      }
      if (await repository.findByPhone(phone)) {
        await deliver(phone, 'Bozor.tj: этот номер уже зарегистрирован. Войдите или восстановите пароль.', randomUUID())
        return
      }
      await sendNewCode(phone, purpose)
    },

    async register(input: { name: string; phone: string; password: string; code: string }) {
      const codeId = await checkCode(input.phone, 'register', input.code)
      const userId = await repository.createBuyer(codeId, {
        name: input.name,
        phone: input.phone,
        passwordHash: await hash(input.password),
      })
      const user = userId ? await repository.findById(userId) : undefined
      if (!user) throw badCode()
      return { user: toUser(user), token: await sessions.create(user.id) }
    },

    async login(phone: string, password: string, ip: string) {
      await limiter.consume(`login-ip:${ip}`, 100, LOGIN_WINDOW)
      // 10 неудач с одного адреса не закрывают вход хозяину номера с другого.
      await limiter.consume(`login-pair:${ip}:${phone}`, 10, LOGIN_WINDOW)
      // Общий лимит на номер: подбирать пароль с многих адресов тоже нельзя.
      await limiter.consume(`login-phone:${phone}`, 50, LOGIN_WINDOW)
      const user = await repository.findByPhone(phone)
      const matches = await verify(user?.passwordHash ?? (await dummyHash), password)
      if (!user || !matches) throw badCredentials()
      if (user.blocked) throw new AppError(403, 'BLOCKED', 'Аккаунт заблокирован. Напишите в поддержку')
      await limiter.refund(`login-ip:${ip}`)
      await limiter.reset(`login-pair:${ip}:${phone}`)
      await limiter.refund(`login-phone:${phone}`)
      return { user: toUser(user), token: await sessions.create(user.id) }
    },

    async resetPassword(input: { phone: string; password: string; code: string }, ip: string) {
      const codeId = await checkCode(input.phone, 'reset_password', input.code)
      const user = await repository.findByPhone(input.phone)
      if (!user || !(await repository.changePassword(codeId, user.id, await hash(input.password)))) throw badCode()
      await sessions.destroyAll(user.id)
      // Хозяин подтвердил номер: прежние неудачи больше не мешают ему войти.
      await limiter.reset(`login-pair:${ip}:${input.phone}`)
      await limiter.reset(`login-phone:${input.phone}`)
      return user.id
    },
  }
}
export type AuthService = ReturnType<typeof createAuthService>
