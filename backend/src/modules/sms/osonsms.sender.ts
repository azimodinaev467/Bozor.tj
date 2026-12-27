// Протокол OsonSMS 2.0.2: https://osonsms.com/docs/sms-api-documentation.pdf
import { z } from 'zod'
import { SmsError, type SmsSender } from './sms.sender'

const URL_SEND = 'https://api.osonsms.com/sendsms_v1.php'
const TIMEOUT_MS = 20_000
const DUPLICATE_TXN = 108

const successSchema = z.object({ status: z.literal('ok'), msg_id: z.union([z.string(), z.number()]) })
const errorSchema = z.object({ error: z.object({ code: z.coerce.number() }) })

export function createOsonSmsSender(config: { login: string; token: string; from: string }, fetchFn: typeof fetch = fetch): SmsSender {
  return {
    async send({ phone, text, txnId }) {
      const url = new URL(URL_SEND)
      url.search = new URLSearchParams({
        from: config.from,
        phone_number: phone,
        msg: text,
        login: config.login,
        txn_id: txnId,
        is_confidential: 'true',
      }).toString()
      const request = () => fetchFn(url, { headers: { Authorization: `Bearer ${config.token}` }, signal: AbortSignal.timeout(TIMEOUT_MS) })

      // После тайм-аута повторяется тот же запрос с тем же txn_id: второй SMS не уйдёт.
      // Адрес с текстом кода и исходная ошибка наружу не передаются.
      const response = await request()
        .catch(request)
        .catch(() => {
          throw new SmsError('OsonSMS не отвечает')
        })
      const body: unknown = await response.json().catch(() => null)

      const success = successSchema.safeParse(body)
      if (response.status === 201 && success.success) return { msgId: String(success.data.msg_id) }
      const failure = errorSchema.safeParse(body)
      if (failure.success && failure.data.error.code === DUPLICATE_TXN) return { msgId: null }
      throw new SmsError(`OsonSMS: HTTP ${response.status}, код ${failure.success ? failure.data.error.code : 'нет'}`)
    },
  }
}
