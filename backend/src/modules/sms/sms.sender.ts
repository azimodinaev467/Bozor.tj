import type { Logger } from 'pino'

export interface SmsMessage {
  phone: string
  text: string
  txnId: string
}
export interface SmsSender {
  send(message: SmsMessage): Promise<{ msgId: string | null }>
}

export class SmsError extends Error {}

// Только для разработки: SMS не отправляется, текст виден в консоли API.
export function createConsoleSender(logger: Logger): SmsSender {
  return {
    async send({ phone, text }) {
      logger.warn(`ТЕСТОВЫЙ РЕЖИМ SMS (не отправлено) на ${phone}: ${text}`)
      return { msgId: null }
    },
  }
}
