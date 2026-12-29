import { auditEntrySchema, BACKGROUND_HEADER, pageSchema, userSchema } from '@bozor/shared'
import { createHash } from 'node:crypto'
import { Redis } from 'ioredis'
import type pg from 'pg'
import { pino } from 'pino'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app'
import { createPool } from '../src/db/pool'
import { ADMIN_IDLE_SECONDS, ADMIN_SESSION_SECONDS, createSessions, SESSION_SECONDS } from '../src/modules/auth/sessions'
import { base32, createSecondFactor, matchingStep, newSecret, stepAt, totpCode } from '../src/modules/auth/totp'
import type { SmsMessage } from '../src/modules/sms/sms.sender'
import { createTestDatabase } from './helpers/database'
import { databaseIdle } from './helpers/idle'

const ORIGIN = 'http://localhost:3000'
const PHONE = '992900000001'
const PASSWORD = 'correct-horse-1'

let pool: pg.Pool
let redis: Redis
let app: ReturnType<typeof createApp>
let deps: Parameters<typeof createApp>[0]
let sent: SmsMessage[] = []
let smsFails = false
// Пока обещание не выполнено, SMS «в пути».
let smsDelay: Promise<void> | undefined

beforeAll(async () => {
  const database = await createTestDatabase('bozor_test_auth')
  database.migrate('up')
  const logger = pino({ level: 'silent' })
  pool = createPool(database.url, logger)
  // База Redis номер 15 отведена под тесты и очищается.
  const redisUrl = new URL(process.env.REDIS_URL ?? 'redis://localhost:6379')
  redisUrl.pathname = '/15'
  redis = new Redis(redisUrl.toString())
  deps = {
    pool,
    redis,
    logger,
    corsOrigin: ORIGIN,
    codeSecret: 'test-secret-test-secret-test-secret',
    production: false,
    uploadDir: 'uploads-test',
    trustProxy: '127.0.0.1, ::1',
    smsPowBits: 0,
    sms: {
      async send(message) {
        await smsDelay
        if (smsFails) throw new Error('нет связи')
        sent.push(message)
        return { msgId: 'm1' }
      },
    },
  }
  app = createApp(deps)
})
afterAll(async () => {
  await redis?.quit()
  await pool?.end()
})
beforeEach(async () => {
  sent = []
  smsFails = false
  smsDelay = undefined
  flow = ''
  await redis.flushdb()
  await databaseIdle(pool)
  await pool.query('TRUNCATE users, sms_codes RESTART IDENTITY CASCADE')
})

// Как браузер: метку, выданную при запросе кода, отправляет обратно вместе с кодом.
let flow = ''
const post = (path: string, body: object, cookie?: string) => {
  const call = request(app).post(`/api/v1/auth${path}`).set('Origin', ORIGIN)
  const cookies = [cookie, flow].filter(Boolean).join('; ')
  if (cookies) call.set('Cookie', cookies)
  return call.send(body).expect((response) => {
    flow = namedCookie(response, 'flow') || flow
  })
}
const namedCookie = (response: request.Response, name: string) =>
  ([response.headers['set-cookie'] ?? []].flat() as string[]).find((cookie) => cookie.startsWith(`${name}=`))?.split(';')[0] ?? ''
const get = (path: string, cookie?: string) => {
  const call = request(app).get(`/api/v1${path}`)
  return cookie ? call.set('Cookie', cookie) : call
}
const lastCode = () => sent.at(-1)?.text.match(/\d{6}/)?.[0] ?? ''
const cookieOf = (response: request.Response) => namedCookie(response, 'sid')
const sendCode = async (phone = PHONE, purpose = 'register') => {
  await redis.del(`limit:sms-cooldown:${phone}`)
  const before = sent.length
  const response = await post('/sms', { phone, purpose })
  // Код сброса уходит уже после ответа: дожидаемся его, если такой номер есть.
  if (
    purpose === 'reset_password' &&
    response.status === 200 &&
    (await pool.query('SELECT 1 FROM users WHERE phone = $1', [phone])).rowCount
  )
    await vi.waitFor(() => expect(sent.length).toBeGreaterThan(before))
  return response
}
const register = async (phone = PHONE) => {
  await sendCode(phone)
  const response = await post('/register', { name: 'Тест', phone, password: PASSWORD, code: lastCode() })
  expect(response.status).toBe(201)
  return { response, cookie: cookieOf(response), id: String(response.body.data.id) }
}

describe('регистрация', () => {
  it('создаёт покупателя с httpOnly cookie; пароль и код хранятся хэшами', async () => {
    const { response, cookie } = await register('+992 90 000-00-01')
    expect(userSchema.parse(response.body.data)).toMatchObject({ phone: PHONE, roles: ['buyer'] })
    expect(String(response.headers['set-cookie'])).toMatch(/HttpOnly/)
    expect(String(response.headers['set-cookie'])).toMatch(/SameSite=Lax/)
    expect((await get('/auth/me', cookie)).body.data.phone).toBe(PHONE)

    const user = await pool.query('SELECT password_hash FROM users')
    expect(user.rows[0].password_hash).toMatch(/^\$argon2id\$/)
    const code = await pool.query('SELECT code_hash, msg_id FROM sms_codes')
    expect(code.rows[0].code_hash).toHaveLength(64)
    expect(code.rows[0].code_hash).not.toContain(lastCode())
    expect(code.rows[0].msg_id).toBe('m1')
  })

  it('роль из запроса игнорируется: админом не зарегистрироваться', async () => {
    await sendCode()
    const response = await post('/register', { name: 'Х', phone: PHONE, password: PASSWORD, code: lastCode(), roles: ['admin'] })
    expect(response.body.data.roles).toEqual(['buyer'])
  })

  it('после 5 неверных попыток не принимает и верный код', async () => {
    await sendCode()
    const code = lastCode()
    const wrong = code === '000000' ? '111111' : '000000'
    for (let i = 0; i < 5; i++)
      expect((await post('/register', { name: 'Т', phone: PHONE, password: PASSWORD, code: wrong })).status).toBe(400)
    const response = await post('/register', { name: 'Т', phone: PHONE, password: PASSWORD, code })
    expect(response.body.error.code).toBe('BAD_CODE')
  })

  it('не принимает просроченный код', async () => {
    await sendCode()
    await pool.query("UPDATE sms_codes SET expires_at = now() - interval '1 second'")
    expect((await post('/register', { name: 'Т', phone: PHONE, password: PASSWORD, code: lastCode() })).status).toBe(400)
  })

  it('один код из двух одновременных запросов срабатывает один раз', async () => {
    await sendCode()
    const body = { name: 'Т', phone: PHONE, password: PASSWORD, code: lastCode() }
    const results = await Promise.all([post('/register', body), post('/register', body)])
    expect(results.map((r) => r.status).sort()).toEqual([201, 400])
  })

  it('для занятого номера отвечает так же, но кода не шлёт', async () => {
    await register()
    const response = await sendCode()
    expect(response.status).toBe(200)
    expect(sent.at(-1)?.text).not.toMatch(/\d{6}/)
  })

  it('занятый и свободный номер выполняют одни и те же запросы к базе', async () => {
    await register()
    const queries = async (phone: string) => {
      const spy = vi.spyOn(pool, 'query')
      expect((await sendCode(phone)).status).toBe(200)
      const seen = spy.mock.calls.map((call) => String(call[0]).trim().slice(0, 30))
      spy.mockRestore()
      return seen
    }
    const taken = await queries(PHONE)
    const free = await queries('992900000555')
    expect(taken).toEqual(free)
    expect(taken.length).toBeGreaterThanOrEqual(3)
  })
})

describe('простые пароли', () => {
  it('частый пароль, повтор одного знака и свой номер не принимаются при регистрации и сбросе', async () => {
    await sendCode()
    const code = lastCode()
    for (const password of ['12345678', 'Password123', 'qqqqqqqqqq', `my${PHONE.slice(3)}`]) {
      const registered = await post('/register', { name: 'Тест', phone: PHONE, password, code })
      expect(registered.status, password).toBe(422)
      expect((await post('/reset-password', { phone: PHONE, password, code })).status, password).toBe(422)
    }
    // Отказ по паролю не тратит код: после исправления он ещё действует.
    expect((await post('/register', { name: 'Тест', phone: PHONE, password: PASSWORD, code })).status).toBe(201)
  })
})

describe('лимиты SMS', () => {
  it('повторная отправка не раньше чем через 60 секунд', async () => {
    await post('/sms', { phone: PHONE, purpose: 'register' })
    const again = await post('/sms', { phone: PHONE, purpose: 'register' })
    expect(again.status).toBe(429)
    expect(Number(again.headers['retry-after'])).toBeGreaterThan(50)
    expect(sent).toHaveLength(1)
  })

  it('не больше 5 в час на номер', async () => {
    for (let i = 0; i < 5; i++) expect((await sendCode()).status).toBe(200)
    expect((await sendCode()).status).toBe(429)
  })

  it('исчерпанные одним адресом запросы не мешают хозяину номера', async () => {
    for (let i = 0; i < 6; i++) await sendCode()
    await redis.del(`limit:sms-cooldown:${PHONE}`)
    const owner = await post('/sms', { phone: PHONE, purpose: 'register' }).set('X-Forwarded-For', '203.0.113.20')
    expect(owner.status).toBe(200)
  })

  it('с многих адресов на один номер не больше 10 SMS в час', async () => {
    const from = async (n: number) => {
      await redis.del(`limit:sms-cooldown:${PHONE}`)
      return post('/sms', { phone: PHONE, purpose: 'register' }).set('X-Forwarded-For', `203.0.113.${n}`)
    }
    for (let i = 0; i < 10; i++) expect((await from(i)).status).toBe(200)
    expect((await from(99)).status).toBe(429)
  })

  it('не больше 20 в час с одного IP на разные номера', async () => {
    for (let i = 0; i < 20; i++) expect((await sendCode(`9929000001${String(i).padStart(2, '0')}`)).status).toBe(200)
    expect((await sendCode('992900000999')).status).toBe(429)
  })

  it('новые номера получают не больше 70% суточных SMS, остальное остаётся своим; админ предупреждён', async () => {
    await register()
    const admin = await register('992900000002')
    await pool.query("INSERT INTO user_roles (user_id, role) VALUES ($1, 'admin')", [admin.id])
    await redis.flushdb()
    const small = createApp({ ...deps, smsDailyLimit: 10 })
    const ask = (phone: string, purpose: string, n: number) =>
      request(small).post('/api/v1/auth/sms').set('Origin', ORIGIN).set('X-Forwarded-For', `203.0.113.${n}`).send({ phone, purpose })
    for (let i = 0; i < 7; i++) expect((await ask(`99290000050${i}`, 'register', i)).status).toBe(200)
    expect((await ask('992900000509', 'register', 9)).status).toBe(429)
    const told = await pool.query("SELECT user_id FROM notifications WHERE type = 'admin.alert'")
    expect(told.rows).toEqual([{ user_id: admin.id }])

    // Запросы сброса на чужие номера не тратят лимит: SMS по ним не уходит.
    for (let i = 0; i < 8; i++) expect((await ask(`99290000070${i}`, 'reset_password', 20 + i)).status).toBe(200)
    sent = []
    expect((await ask(PHONE, 'reset_password', 40)).status).toBe(200)
    await vi.waitFor(() => expect(sent).toHaveLength(1))
  })

  it('коды уходят только на таджикские номера', async () => {
    sent = []
    for (const phone of ['+7 900 000-00-00', '+1 202 555 0100', '00998901234567'])
      expect((await post('/sms', { phone, purpose: 'register' })).status, phone).toBe(422)
    expect(sent).toHaveLength(0)
  })

  it('если SMS не ушёл, код удаляется и можно повторить сразу', async () => {
    smsFails = true
    expect((await post('/sms', { phone: PHONE, purpose: 'register' })).status).toBe(502)
    expect((await pool.query('SELECT 1 FROM sms_codes')).rowCount).toBe(0)
    smsFails = false
    expect((await post('/sms', { phone: PHONE, purpose: 'register' })).status).toBe(200)
  })
})

describe('лимиты у каждого посетителя свои', () => {
  // Сайт дописывает настоящий адрес в конец: слева может быть всё, что выдумал посетитель.
  const from = (address: string, phone = PHONE, password = 'wrong-password') =>
    post('/login', { phone, password }).set('X-Forwarded-For', `1.2.3.4, ${address}`)

  it('исчерпанный лимит одного адреса не мешает другим, выдуманный адрес не помогает', async () => {
    await register()
    await redis.set('limit:login-ip:203.0.113.5', 100, 'EX', 900)
    expect((await from('203.0.113.5', PHONE, PASSWORD)).status).toBe(429)
    expect((await from('203.0.113.6', PHONE, PASSWORD)).status).toBe(200)
  })

  it('в лимит адреса идут только неудачные входы', async () => {
    await register()
    for (let i = 0; i < 3; i++) expect((await from('203.0.113.7', PHONE, PASSWORD)).status).toBe(200)
    expect(await redis.get('limit:login-ip:203.0.113.7')).toBe('0')
    await from('203.0.113.7')
    expect(await redis.get('limit:login-ip:203.0.113.7')).toBe('1')
  })
})

describe('вход и выход', () => {
  it('неверный телефон и неверный пароль дают одинаковый ответ', async () => {
    await register()
    const noUser = await post('/login', { phone: '992900000777', password: PASSWORD })
    const badPassword = await post('/login', { phone: PHONE, password: 'wrong-password' })
    expect(noUser.status).toBe(401)
    expect(noUser.body).toEqual(badPassword.body)
  })

  it('после 10 попыток одного пароля мало: нужен ещё код из SMS', async () => {
    await register()
    for (let i = 0; i < 10; i++) await post('/login', { phone: PHONE, password: 'wrong-password' })
    const response = await post('/login', { phone: PHONE, password: PASSWORD })
    expect(response.status).toBe(202)
    expect(namedCookie(response, 'sid')).toBe('')
  })

  it('чужие неудачи с другого адреса не закрывают вход хозяину', async () => {
    await register()
    const attacker = () => post('/login', { phone: PHONE, password: 'wrong-password' }).set('X-Forwarded-For', '203.0.113.30')
    for (let i = 0; i < 12; i++) await attacker()
    expect((await attacker()).status).toBe(202)
    expect((await post('/login', { phone: PHONE, password: PASSWORD }).set('X-Forwarded-For', '203.0.113.31')).status).toBe(200)
  })

  it('с многих адресов пароль не подобрать: общий лимит на номер 50', async () => {
    await register()
    const from = (n: number, password: string) => post('/login', { phone: PHONE, password }).set('X-Forwarded-For', `203.0.113.${n}`)
    for (let i = 0; i < 50; i++) expect((await from(i, 'wrong-password')).status).toBe(401)
    expect((await from(60, 'wrong-password')).status).toBe(202)
    expect((await from(61, PASSWORD)).status).toBe(202)
  })

  it('выход уничтожает сессию на сервере', async () => {
    const { cookie } = await register()
    expect((await post('/logout', {}, cookie)).status).toBe(204)
    expect((await get('/auth/me', cookie)).status).toBe(401)
  })

  it('блокировка действует на открытую сессию и на вход', async () => {
    const { cookie } = await register()
    await pool.query('UPDATE users SET blocked_at = now()')
    expect((await get('/auth/me', cookie)).status).toBe(401)
    expect((await post('/login', { phone: PHONE, password: PASSWORD })).status).toBe(403)
  })

  it('выдуманная cookie не даёт входа', async () => {
    expect((await get('/auth/me', 'sid=fake')).status).toBe(401)
  })
})

describe('сброс пароля не выдаёт, есть ли номер', () => {
  it('ответ приходит, не дожидаясь SMS, и для своего номера, и для чужого', async () => {
    await register()
    sent = []
    let deliver = () => {}
    smsDelay = new Promise<void>((done) => (deliver = done))
    for (const phone of [PHONE, '992900000777']) {
      await redis.del(`limit:sms-cooldown:${phone}`)
      expect((await post('/sms', { phone, purpose: 'reset_password' })).status).toBe(200)
    }
    expect(sent).toHaveLength(0)
    deliver()
    await vi.waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]?.phone).toBe(PHONE)
  })
})

describe('срок входа и выход везде', () => {
  it('сессия не продлевается: живёт 30 дней от входа', async () => {
    const { cookie } = await register()
    const [key] = await redis.keys('session:*')
    await redis.expire(key as string, 100)
    expect((await get('/auth/me', cookie)).status).toBe(200)
    expect(await redis.ttl(key as string)).toBeLessThanOrEqual(100)
  })

  it('«выйти на всех устройствах» закрывает все сессии этого человека', async () => {
    const { cookie } = await register()
    const second = cookieOf(await post('/login', { phone: PHONE, password: PASSWORD }))
    await pool.query(
      "INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth) VALUES (1, 'https://fcm.googleapis.com/x', 'k', 'a')",
    )
    expect((await post('/logout-all', {})).status).toBe(401)
    expect((await post('/logout-all', {}, cookie)).status).toBe(204)
    expect((await get('/auth/me', cookie)).status).toBe(401)
    expect((await get('/auth/me', second)).status).toBe(401)
    expect((await pool.query('SELECT 1 FROM push_subscriptions')).rowCount).toBe(0)
  })
})

describe('восстановление пароля', () => {
  it('меняет пароль и закрывает все старые сессии', async () => {
    const { cookie } = await register()
    await sendCode(PHONE, 'reset_password')
    expect((await post('/reset-password', { phone: PHONE, password: 'new-password-2', code: lastCode() })).status).toBe(204)
    expect((await get('/auth/me', cookie)).status).toBe(401)
    expect((await post('/login', { phone: PHONE, password: PASSWORD })).status).toBe(401)
    expect((await post('/login', { phone: PHONE, password: 'new-password-2' })).status).toBe(200)
  })

  it('для незнакомого номера отвечает так же и ничего не шлёт', async () => {
    expect((await sendCode('992900000888', 'reset_password')).status).toBe(200)
    expect(sent).toHaveLength(0)
  })

  it('код регистрации не подходит для смены пароля', async () => {
    await sendCode()
    expect((await post('/reset-password', { phone: PHONE, password: 'new-password-2', code: lastCode() })).status).toBe(400)
  })
})

describe('права ролей', () => {
  const paths = ['/admin/anything', '/seller/anything']

  it('гость получает 401, покупатель 403', async () => {
    const { cookie } = await register()
    for (const path of paths) {
      expect((await get(path)).status).toBe(401)
      expect((await get(path, cookie)).status).toBe(403)
    }
  })

  it('продавец проходит только к продавцу, админ только в админку; снятие роли действует сразу', async () => {
    const { cookie, id } = await register()
    await pool.query("INSERT INTO user_roles (user_id, role) VALUES ($1, 'seller')", [id])
    // 404: проверка роли пройдена, а такого маршрута нет.
    expect((await get('/seller/anything', cookie)).status).toBe(404)
    expect((await get('/admin/anything', cookie)).status).toBe(403)

    await pool.query("UPDATE user_roles SET role = 'admin' WHERE user_id = $1 AND role = 'seller'", [id])
    // Права администратора начинают действовать только после нового входа.
    expect((await get('/admin/anything', cookie)).status).toBe(401)
    const admin = cookieOf(await post('/login', { phone: PHONE, password: PASSWORD }))
    expect((await get('/admin/anything', admin)).status).toBe(404)
    expect((await get('/seller/anything', admin)).status).toBe(403)

    await pool.query("DELETE FROM user_roles WHERE user_id = $1 AND role = 'admin'", [id])
    expect((await get('/admin/anything', admin)).status).toBe(403)
  })
})

describe('закрытые разделы API', () => {
  const paths = ['/admin', '/admin/users', '/admin/payments/1', '/seller', '/seller/orders', '/seller/products/1']
  const call = (method: 'get' | 'post' | 'patch' | 'delete', path: string, cookie?: string) => {
    const pending = request(app)[method](`/api/v1${path}`).set('Origin', ORIGIN)
    return cookie ? pending.set('Cookie', cookie) : pending
  }

  it('гость и поддельный cookie получают 401', async () => {
    for (const path of paths)
      for (const method of ['get', 'post', 'patch', 'delete'] as const) {
        expect((await call(method, path)).status, `${method} ${path}`).toBe(401)
        expect((await call(method, path, 'sid=fake')).status, `${method} ${path}`).toBe(401)
      }
  })

  it('покупатель получает 403', async () => {
    await post('/sms', { phone: PHONE, purpose: 'register' })
    const code = String(sent.at(-1)?.text.match(/\d{6}/)?.[0])
    const registered = await post('/register', { name: 'Покупатель', phone: PHONE, password: PASSWORD, code })
    const cookie = cookieOf(registered)
    for (const path of paths)
      for (const method of ['get', 'post', 'patch', 'delete'] as const)
        expect((await call(method, path, cookie)).status, `${method} ${path}`).toBe(403)
  })
})

describe('корзина, избранное, заказы и чаты', () => {
  const paths = ['/cart', '/cart/items', '/me/favorites', '/me/favorites/1', '/checkout', '/orders', '/conversations/1/messages']

  it('гость и поддельный cookie получают 401', async () => {
    for (const path of paths) {
      for (const cookie of ['', 'sid=fake']) {
        expect((await request(app).get(`/api/v1${path}`).set('Cookie', cookie)).status, path).toBe(401)
        const write = await request(app).post(`/api/v1${path}`).set('Origin', ORIGIN).set('Cookie', cookie)
        expect(write.status, path).toBe(401)
      }
    }
  })

  it('каталог открыт гостю', async () => {
    expect((await request(app).get('/api/v1/categories')).status).toBe(200)
  })
})

describe('сессии', () => {
  it('список сессий живёт не меньше самой новой из них', async () => {
    const sessions = createSessions(redis)
    await sessions.create('1')
    await redis.expire('user-sessions:1', 10)
    await sessions.create('1')
    expect(await redis.ttl('user-sessions:1')).toBeGreaterThan(SESSION_SECONDS - 60)
  })
})

describe('CSRF', () => {
  it('изменяющий запрос без своего Origin отклоняется', async () => {
    const without = await request(app).post('/api/v1/auth/login').send({ phone: PHONE, password: PASSWORD })
    const foreign = await request(app).post('/api/v1/auth/logout').set('Origin', 'https://evil.example')
    expect(without.status).toBe(403)
    expect(foreign.status).toBe(403)
  })
})

describe('чужие попытки не закрывают вход хозяину', () => {
  // Нападающий: много адресов, ни пароля, ни устройства хозяина, своя метка браузера.
  const attack = (path: string, body: object, n: number) =>
    request(app).post(`/api/v1/auth${path}`).set('Origin', ORIGIN).set('X-Forwarded-For', `198.51.100.${n}`).send(body)
  const flood = async () => {
    for (let i = 0; i < 55; i++) await attack('/login', { phone: PHONE, password: 'wrong-password' }, i)
  }
  const stepCode = async () => {
    const before = sent.length
    const response = await post('/login', { phone: PHONE, password: PASSWORD })
    expect(response.status).toBe(202)
    await vi.waitFor(() => expect(sent.length).toBe(before + 1))
    return lastCode()
  }
  const wrongFor = (code: string) => (code === '000000' ? '111111' : '000000')

  it('со знакомого устройства вход идёт по паролю, как обычно', async () => {
    const device = namedCookie((await register()).response, 'dev')
    expect(device).not.toBe('')
    await flood()
    sent = []
    const response = await post('/login', { phone: PHONE, password: PASSWORD }, device)
    expect(response.status).toBe(200)
    expect(sent).toHaveLength(0)
    // Метка устройства меняется при каждом входе, старая больше не действует.
    const next = namedCookie(response, 'dev')
    expect(next).not.toBe(device)
    flow = ''
    expect((await post('/login', { phone: PHONE, password: PASSWORD }, device)).status).toBe(202)
  })

  it('с нового устройства вход открывает код из SMS, и устройство становится знакомым', async () => {
    await register()
    await flood()
    const response = await post('/login/code', { code: await stepCode() })
    expect(response.status).toBe(200)
    expect(userSchema.parse(response.body.data).phone).toBe(PHONE)
    expect(namedCookie(response, 'sid')).not.toBe('')
    const again = await post('/login', { phone: PHONE, password: PASSWORD }, namedCookie(response, 'dev'))
    expect(again.status).toBe(200)
  })

  it('чужой не тратит ни SMS хозяина, ни попытки его кода', async () => {
    await register()
    sent = []
    await flood()
    expect(sent).toHaveLength(0)
    const code = await stepCode()
    for (let i = 0; i < 10; i++) expect((await attack('/login/code', { code: wrongFor(code) }, i)).status).toBe(400)
    expect((await post('/login/code', { code })).status).toBe(200)
  })

  it('пароль этим не подобрать: ответы одинаковые, а без своей метки код не подходит', async () => {
    await register()
    await flood()
    for (let i = 0; i < 55; i++) await attack('/login', { phone: '992900000777', password: 'wrong-password' }, i + 60)
    sent = []
    const right = await attack('/login', { phone: PHONE, password: PASSWORD }, 200)
    const wrong = await attack('/login', { phone: PHONE, password: 'wrong-password' }, 201)
    const stranger = await attack('/login', { phone: '992900000777', password: PASSWORD }, 202)
    for (const other of [wrong, stranger]) {
      expect(other.status).toBe(right.status)
      expect(other.body).toEqual(right.body)
    }
    await vi.waitFor(() => expect(sent).toHaveLength(1))
    expect((await post('/login/code', { code: lastCode() })).status).toBe(400)
  })

  it('код входа принимает не больше 5 попыток и один раз', async () => {
    await register()
    await flood()
    const code = await stepCode()
    for (let i = 0; i < 5; i++) expect((await post('/login/code', { code: wrongFor(code) })).status).toBe(400)
    expect((await post('/login/code', { code })).status).toBe(400)

    await redis.del(`limit:sms-stepup-cooldown:${PHONE}`)
    const next = await stepCode()
    expect((await post('/login/code', { code: next })).status).toBe(200)
    expect((await post('/login/code', { code: next })).status).toBe(400)
  })

  it('код регистрации и сброса нельзя израсходовать из другого браузера', async () => {
    await sendCode()
    const code = lastCode()
    for (let i = 0; i < 6; i++) await attack('/register', { name: 'Х', phone: PHONE, password: PASSWORD, code: wrongFor(code) }, i)
    expect((await post('/register', { name: 'Тест', phone: PHONE, password: PASSWORD, code })).status).toBe(201)
  })

  it('восстановление пароля с своего устройства не зависит от лимитов номера', async () => {
    const device = namedCookie((await register()).response, 'dev')
    for (const key of ['sms-hour', 'sms-day']) await redis.set(`limit:${key}:${PHONE}`, 1000, 'EX', 900)
    sent = []
    expect((await attack('/sms', { phone: PHONE, purpose: 'reset_password' }, 1)).status).toBe(429)
    expect((await post('/sms', { phone: PHONE, purpose: 'reset_password' }, device)).status).toBe(200)
    await vi.waitFor(() => expect(sent).toHaveLength(1))
    const reset = await post('/reset-password', { phone: PHONE, password: 'new-password-2', code: lastCode() }, device)
    expect(reset.status).toBe(204)
  })

  it('смена пароля и «выйти везде» забывают прежние устройства', async () => {
    const { cookie, response } = await register()
    const device = namedCookie(response, 'dev')
    await post('/logout-all', {}, cookie)
    expect((await pool.query('SELECT 1 FROM user_devices')).rowCount).toBe(0)
    await flood()
    expect((await post('/login', { phone: PHONE, password: PASSWORD }, device)).status).toBe(202)
  })
})

describe('проверка от ботов перед SMS', () => {
  const guarded = () => createApp({ ...deps, smsPowBits: 8 })
  const call = (app: ReturnType<typeof createApp>, path: string, body: object) =>
    request(app).post(`/api/v1/auth${path}`).set('Origin', ORIGIN).send(body)
  const solve = (challenge: string, ok = true) => {
    for (let nonce = 0; ; nonce++) {
      const first = createHash('sha256').update(`${challenge}:${nonce}`).digest()[0]
      if ((first === 0) === ok) return String(nonce)
    }
  }

  it('без решённой задачи SMS не уходит; решение действует один раз', async () => {
    const app = guarded()
    const { challenge } = (await call(app, '/sms/challenge', {})).body.data as { challenge: string }
    const body = { phone: PHONE, purpose: 'register' }
    const [expires, random] = challenge.split('.')
    for (const wrong of [
      {},
      { challenge, nonce: solve(challenge, false) },
      { challenge: `${expires}.${random}.fake`, nonce: '1' },
      { challenge: challenge.replace(/^\d+/, '1'), nonce: '1' },
    ])
      expect((await call(app, '/sms', { ...body, ...wrong })).body.error.code).toBe('BOT_CHECK')
    expect(sent).toHaveLength(0)

    const nonce = solve(challenge)
    expect((await call(app, '/sms', { ...body, challenge, nonce })).status).toBe(200)
    await redis.del(`limit:sms-cooldown:${PHONE}`)
    expect((await call(app, '/sms', { ...body, challenge, nonce })).status).toBe(403)
    expect(sent).toHaveLength(1)
  })
})

describe('защита администратора', () => {
  const secondFactor = () => createSecondFactor(pool, deps.codeSecret)
  const makeAdmin = async (phone = PHONE) => {
    const { id } = await register(phone)
    await pool.query("INSERT INTO user_roles (user_id, role) VALUES ($1, 'admin')", [id])
    return id
  }
  const login = (password = PASSWORD) => {
    flow = ''
    return post('/login', { phone: PHONE, password })
  }
  const enable = async (id: string) => {
    const secret = newSecret()
    return { secret, codes: await secondFactor().enable(id, secret) }
  }
  const audit = async (action: string) => (await pool.query('SELECT * FROM audit_log WHERE action = $1 ORDER BY id', [action])).rows
  const notes = async () => (await pool.query("SELECT type FROM notifications WHERE type LIKE 'admin.%' ORDER BY id")).rows.length

  it('считает коды по RFC 6238', () => {
    const secret = base32(Buffer.from('12345678901234567890'))
    expect(totpCode(secret, stepAt(59_000))).toBe('287082')
    expect(totpCode(secret, stepAt(1111111109_000))).toBe('081804')
    expect(matchingStep(secret, '287082', 59_000)).toBe(1)
    expect(matchingStep(secret, '287082', 180_000)).toBeNull()
  })

  it('вход администратора короткий, старый обычный вход прав не даёт', async () => {
    const { cookie } = await register()
    await pool.query("INSERT INTO user_roles (user_id, role) SELECT id, 'admin' FROM users")
    // Вход, сделанный до выдачи прав, живёт 30 дней и администратору не годится.
    expect((await get('/auth/me', cookie)).status).toBe(401)

    const response = await login()
    const admin = cookieOf(response)
    expect(String(response.headers['set-cookie'])).toContain(`Max-Age=${ADMIN_SESSION_SECONDS}`)
    expect((await get('/admin/audit', admin)).status).toBe(200)
    for (const name of await redis.keys('session:*')) {
      if (!(await redis.get(name))?.includes('|')) continue
      expect(await redis.ttl(name)).toBeLessThanOrEqual(ADMIN_IDLE_SECONDS)
      // Двенадцать часов прошли: действия не спасают.
      await redis.set(name, `${(await redis.get(name))?.split('|')[0]}|${Date.now() - 1000}|0`, 'KEEPTTL')
    }
    expect((await get('/auth/me', admin)).status).toBe(401)
  })

  const adminSession = async () => {
    for (const name of await redis.keys('session:*')) if ((await redis.get(name))?.includes('|')) return name
    throw new Error('нет входа администратора')
  }

  it('фоновые запросы вход не продлевают, действия продлевают', async () => {
    await makeAdmin()
    const cookie = cookieOf(await login())
    const session = await adminSession()
    await redis.expire(session, 100)
    expect((await get('/auth/me', cookie).set(BACKGROUND_HEADER, '1')).status).toBe(200)
    expect((await get('/admin/audit', cookie).set(BACKGROUND_HEADER, '1')).status).toBe(200)
    expect(await redis.ttl(session)).toBeLessThanOrEqual(100)
    expect((await get('/auth/me', cookie)).status).toBe(200)
    expect(await redis.ttl(session)).toBeGreaterThan(100)
  })

  it('после часа без действий вход заканчивается, даже пока открытая панель опрашивает сервер', async () => {
    await makeAdmin()
    const cookie = cookieOf(await login())
    // Час почти прошёл: осталось полсекунды.
    await redis.pexpire(await adminSession(), 500)
    const poll = () => get('/auth/me', cookie).set(BACKGROUND_HEADER, '1')
    expect((await poll()).status).toBe(200)
    await vi.waitFor(async () => expect((await poll()).status).toBe(401), { timeout: 3000, interval: 100 })
  })

  it('администратору без второго кода сообщается, что сделать', async () => {
    const id = await makeAdmin()
    const cookie = cookieOf(await login())
    expect((await get('/auth/me', cookie)).body.data.secondFactor).toBeUndefined()
    // Второй код включили после входа: этот вход подтверждён только паролем.
    await enable(id)
    const me = userSchema.parse((await get('/auth/me', cookie)).body.data)
    expect(me.roles).not.toContain('admin')
    expect(me.secondFactor).toBe('login')
  })

  it('со вторым кодом пароля мало; код действует один раз, запасной тоже', async () => {
    const id = await makeAdmin()
    const { secret, codes } = await enable(id)
    const step = await login()
    expect(step.status).toBe(202)
    expect(step.body.data).toEqual({ step: 'totp' })
    expect(namedCookie(step, 'sid')).toBe('')

    const code = totpCode(secret, stepAt(Date.now()))
    const done = await post('/login/totp', { code })
    expect(done.status).toBe(200)
    expect((await get('/admin/audit', cookieOf(done))).status).toBe(200)

    await login()
    expect((await post('/login/totp', { code })).status).toBe(400)
    expect((await post('/login/totp', { code: codes[0] })).status).toBe(200)
    await login()
    expect((await post('/login/totp', { code: codes[0] })).status).toBe(400)
    expect((await post('/login/totp', { code: codes[1]?.toLowerCase().replace('-', '') })).status).toBe(200)
    const stored = await pool.query('SELECT secret, backup_codes FROM user_totp')
    expect(stored.rows[0]?.secret).not.toContain(secret)
    expect(stored.rows[0]?.backup_codes).toHaveLength(8)
    expect(stored.rows[0]?.backup_codes.join()).not.toContain(codes[2]?.replace('-', ''))
  })

  it('без своей метки браузера код не принимается, перебор ограничен, админ предупреждён', async () => {
    const id = await makeAdmin()
    const { secret } = await enable(id)
    await login()
    const valid = () => totpCode(secret, stepAt(Date.now()))
    const stranger = await request(app).post('/api/v1/auth/login/totp').set('Origin', ORIGIN).send({ code: valid() })
    expect(stranger.status).toBe(400)

    const wrong = ['000000', '111111', '222222', '333333', '444444', '555555'].filter((code) => code !== valid()).slice(0, 5)
    for (const code of wrong) expect((await post('/login/totp', { code })).status).toBe(400)
    expect((await post('/login/totp', { code: valid() })).status).toBe(400)
    expect(await audit('admin.totp_failed')).toHaveLength(5)
    expect(await notes()).toBe(1)
    // Новый вход по паролю не обнуляет счётчик попыток.
    for (let i = 0; i < 5; i++) {
      await login()
      await post('/login/totp', { code: '999999' })
    }
    await login()
    expect((await post('/login/totp', { code: valid() })).status).toBe(429)
  })

  it('сброс пароля не даёт входа без второго кода', async () => {
    const id = await makeAdmin()
    await enable(id)
    flow = ''
    sent = []
    await sendCode(PHONE, 'reset_password')
    const reset = await post('/reset-password', { phone: PHONE, password: 'new-password-2', code: lastCode() })
    expect(reset.status).toBe(204)
    expect(namedCookie(reset, 'sid')).toBe('')
    expect((await login('new-password-2')).body.data).toEqual({ step: 'totp' })
  })

  it('в production без второго кода админка закрыта с понятной причиной', async () => {
    await makeAdmin()
    const live = createApp({ ...deps, production: true })
    const origin = (call: request.Test) => call.set('Origin', ORIGIN)
    const response = await origin(request(live).post('/api/v1/auth/login')).send({ phone: PHONE, password: PASSWORD })
    const cookie = namedCookie(response, '__Host-sid')
    expect(cookie).not.toBe('')
    const refused = await request(live).get('/api/v1/admin/audit').set('Cookie', cookie)
    expect(refused.status).toBe(403)
    expect(refused.body.error.code).toBe('TOTP_REQUIRED')
    const me = (await request(live).get('/api/v1/auth/me').set('Cookie', cookie)).body.data
    expect(me.roles).not.toContain('admin')
    expect(me.secondFactor).toBe('setup')
  })

  it('о каждом входе администратора есть запись и уведомление, действия идут в журнал', async () => {
    await makeAdmin()
    const first = cookieOf(await login())
    await login()
    expect(await audit('admin.login')).toHaveLength(2)
    expect(await notes()).toBe(2)

    await request(app).post('/api/v1/admin/shops/999999/block').set('Origin', ORIGIN).set('Cookie', first).send({})
    await get('/admin/audit', first)
    await vi.waitFor(async () => expect(await audit('admin.request')).toHaveLength(1))
    const [entry] = await audit('admin.request')
    expect(entry).toMatchObject({ entity_id: '/api/v1/admin/shops/999999/block' })
    expect(entry.details).toMatchObject({ method: 'POST', status: expect.any(Number) })
    expect(JSON.stringify(entry)).not.toContain(PASSWORD)

    const listed = pageSchema(auditEntrySchema).parse((await get('/admin/audit', first)).body.data)
    expect(listed.items[0]).toMatchObject({ action: 'admin.request', actor: 'Тест' })
  })

  it('покупателю журнал недоступен', async () => {
    const { cookie } = await register()
    expect((await get('/admin/audit', cookie)).status).toBe(403)
    expect((await get('/admin/audit')).status).toBe(401)
  })
})
