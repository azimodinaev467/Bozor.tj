import { describe, expect, it } from 'vitest'
import { createOsonSmsSender } from '../src/modules/sms/osonsms.sender'

const config = { login: 'shop', token: 'token-value', from: 'Bozor' }
const message = { phone: '992900000001', text: 'код 123456', txnId: 'txn-1' }
const reply = (status: number, body: object) => new Response(JSON.stringify(body), { status })

function fakeFetch(...replies: (Response | Error)[]) {
  const calls: { url: URL; auth: string | null }[] = []
  const fetchFn: typeof fetch = async (input, init) => {
    calls.push({ url: new URL(String(input)), auth: new Headers(init?.headers).get('authorization') })
    const next = replies.shift()
    if (!next || next instanceof Error) throw next ?? new Error('нет ответа')
    return next
  }
  return { calls, sender: createOsonSmsSender(config, fetchFn) }
}

describe('OsonSMS', () => {
  it('отправляет поля по документации, токен в заголовке', async () => {
    const { calls, sender } = fakeFetch(reply(201, { status: 'ok', msg_id: 77 }))
    await expect(sender.send(message)).resolves.toEqual({ msgId: '77' })
    const [call] = calls
    expect(call?.url.origin + (call?.url.pathname ?? '')).toBe('https://api.osonsms.com/sendsms_v1.php')
    expect(Object.fromEntries(call?.url.searchParams ?? [])).toEqual({
      from: 'Bozor',
      phone_number: message.phone,
      msg: message.text,
      login: 'shop',
      txn_id: 'txn-1',
      is_confidential: 'true',
    })
    expect(call?.auth).toBe('Bearer token-value')
  })

  it('после тайм-аута повторяет с тем же txn_id; 409 с кодом 108 считается принятым', async () => {
    const { calls, sender } = fakeFetch(new Error('timeout'), reply(409, { error: { code: 108 } }))
    await expect(sender.send(message)).resolves.toEqual({ msgId: null })
    expect(calls.map((c) => c.url.searchParams.get('txn_id'))).toEqual(['txn-1', 'txn-1'])
  })

  it('в тексте ошибки нет токена, номера и кода', async () => {
    for (const replies of [[reply(402, { error: { code: 119 } })], [new Error(`fetch ${message.text}`), new Error('x')]]) {
      const error = await fakeFetch(...replies)
        .sender.send(message)
        .catch((e: Error) => e.message)
      expect(error).toContain('OsonSMS')
      expect(error).not.toMatch(/token-value|123456|992900000001/)
    }
  })
})
