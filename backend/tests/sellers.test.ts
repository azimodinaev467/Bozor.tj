import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { adminApplicationSchema, applicationSchema, shopSchema, type Role } from '@bozor/shared'
import { Redis } from 'ioredis'
import type pg from 'pg'
import { pino } from 'pino'
import sharp from 'sharp'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app'
import { createPool } from '../src/db/pool'
import { createSessions } from '../src/modules/auth/sessions'
import { createSellersRepository } from '../src/modules/sellers/sellers.repository'
import { createTestDatabase } from './helpers/database'
import { databaseIdle } from './helpers/idle'
import { overlap } from './helpers/overlap'

const ORIGIN = 'http://localhost:3000'
let pool: pg.Pool
let redis: Redis
let app: ReturnType<typeof createApp>
let uploadDir: string

beforeAll(async () => {
  const database = await createTestDatabase('bozor_test_sellers')
  database.migrate('up')
  const logger = pino({ level: 'silent' })
  pool = createPool(database.url, logger)
  const redisUrl = new URL(process.env.REDIS_URL ?? 'redis://localhost:6379')
  redisUrl.pathname = '/13'
  redis = new Redis(redisUrl.toString())
  uploadDir = await mkdtemp(join(tmpdir(), 'bozor-logos-'))
  app = createApp({
    pool,
    redis,
    logger,
    uploadDir,
    corsOrigin: ORIGIN,
    codeSecret: 'test-secret-test-secret-test-secret',
    production: false,
    sms: { send: async () => ({ msgId: null }) },
  })
})
afterAll(async () => {
  await redis?.quit()
  await pool?.end()
  if (uploadDir) await rm(uploadDir, { recursive: true, force: true })
})
beforeEach(async () => {
  await redis.flushdb()
  await databaseIdle(pool)
  await pool.query('TRUNCATE users, audit_log RESTART IDENTITY CASCADE')
})

let phone = 900000000
async function signIn(name: string, ...roles: Role[]) {
  const { rows } = await pool.query<{ id: string }>("INSERT INTO users (name, phone, password_hash) VALUES ($1, $2, 'x') RETURNING id", [
    name,
    `992${++phone}`,
  ])
  const id = rows[0]?.id ?? ''
  for (const role of ['buyer', ...roles]) await pool.query('INSERT INTO user_roles (user_id, role) VALUES ($1, $2)', [id, role])
  return { id, cookie: `sid=${await createSessions(redis).create(id, roles.includes('admin') ? { mfa: false } : undefined)}` }
}

const form = (patch: object = {}) =>
  JSON.stringify({
    shopName: 'Гулистон',
    categoryId: '1',
    city: 'Душанбе',
    address: 'ул. Рудаки, 1',
    phone: '900000000',
    description: 'Свежие цветы каждый день',
    selfDelivery: true,
    deliveryPrice: '20,5',
    deliveryAreas: 'Сино, Фирдавси',
    pickup: true,
    rulesAccepted: true,
    ...patch,
  })

const get = (path: string, cookie = '') => request(app).get(`/api/v1${path}`).set('Cookie', cookie)
const post = (path: string, cookie = '') => request(app).post(`/api/v1${path}`).set('Origin', ORIGIN).set('Cookie', cookie)
const submit = (cookie: string, patch?: object) => post('/seller-applications', cookie).field('data', form(patch))
const png = () =>
  sharp({ create: { width: 900, height: 600, channels: 3, background: '#c48b58' } })
    .png()
    .toBuffer()

describe('доступ', () => {
  it('гость получает 401 на всех новых адресах', async () => {
    for (const path of ['/seller-applications/mine', '/admin/applications', '/seller/shop', '/me/notifications'])
      expect((await get(path)).status, path).toBe(401)
    for (const path of ['/seller-applications', '/admin/applications/1/approve', '/admin/applications/1/reject', '/me/notifications/read'])
      expect((await post(path)).status, path).toBe(401)
    expect((await post('/seller-applications').attach('logo', await png(), 'a.png')).status).toBe(401)
    expect(await readdir(uploadDir)).toEqual([])
  })

  it('покупатель и продавец не попадают в админку и не решают заявки', async () => {
    const applicant = await signIn('Заявитель')
    await submit(applicant.cookie)
    for (const other of [await signIn('Покупатель'), await signIn('Продавец', 'seller'), applicant]) {
      expect((await get('/admin/applications', other.cookie)).status).toBe(403)
      expect((await post('/admin/applications/1/approve', other.cookie)).status).toBe(403)
      expect((await post('/admin/applications/1/reject', other.cookie).send({ reason: 'нет' })).status).toBe(403)
    }
    expect((await get('/seller/shop', applicant.cookie)).status).toBe(403)
    expect((await pool.query('SELECT status FROM seller_applications')).rows).toEqual([{ status: 'pending' }])
  })

  it('каждый видит только свою заявку, свой магазин и свои уведомления', async () => {
    const admin = await signIn('Админ', 'admin')
    const first = await signIn('Первый')
    const second = await signIn('Второй')
    await submit(first.cookie, { shopName: 'Магазин первого' })
    expect((await get('/seller-applications/mine', second.cookie)).body.data).toBeNull()
    await submit(second.cookie, { shopName: 'Магазин второго' })
    await post('/admin/applications/1/approve', admin.cookie)
    await post('/admin/applications/2/approve', admin.cookie)

    for (const [user, name] of [
      [first, 'Магазин первого'],
      [second, 'Магазин второго'],
    ] as const) {
      expect(applicationSchema.parse((await get('/seller-applications/mine', user.cookie)).body.data).shopName).toBe(name)
      expect(shopSchema.parse((await get('/seller/shop', user.cookie)).body.data).name).toBe(name)
      const notices = (await get('/me/notifications', user.cookie)).body.data.items
      expect(notices.map((n: { payload: { shopName: string } }) => n.payload.shopName)).toEqual([name])
    }
    // Чтение уведомлений затрагивает только свои.
    await post('/me/notifications/read', first.cookie)
    expect((await get('/me/notifications', second.cookie)).body.data.items[0].read).toBe(false)
  })
})

describe('заявка', () => {
  it('создаётся со сжатым логотипом и видна админу', async () => {
    const admin = await signIn('Админ', 'admin')
    const user = await signIn('Мадина')
    const response = await submit(user.cookie).attach('logo', await png(), 'logo.png')
    expect(response.status).toBe(201)
    const application = applicationSchema.parse(response.body.data)
    expect(application).toMatchObject({
      status: 'pending',
      category: 'Продукты',
      delivery: { self: { price: 20.5, areas: 'Сино, Фирдавси' }, pickup: true },
    })
    const logo = await request(app)
      .get(application.logoUrl ?? '')
      .buffer(true)
    expect(logo.headers['content-type']).toBe('image/webp')
    expect((await sharp(logo.body as Buffer).metadata()).width).toBe(512)

    const list = (await get('/admin/applications', admin.cookie)).body.data
    expect(adminApplicationSchema.parse(list.items[0]).applicant.name).toBe('Мадина')
  })

  it('не принимает неверные поля и файл, который не является картинкой', async () => {
    const user = await signIn('Мадина')
    for (const patch of [{ rulesAccepted: false }, { selfDelivery: false, pickup: false }, { deliveryPrice: '-5' }, { categoryId: '999' }])
      expect((await submit(user.cookie, patch)).status, JSON.stringify(patch)).toBe(422)
    const fake = await submit(user.cookie).attach('logo', Buffer.from('<svg onload=alert(1)>'), 'logo.png')
    expect(fake.status).toBe(422)
    const huge = await submit(user.cookie).attach('logo', Buffer.alloc(6 * 1024 * 1024), 'logo.png')
    expect(huge.status).toBe(413)
    expect((await get('/seller-applications/mine', user.cookie)).body.data).toBeNull()
  })

  it('вторую заявку на проверке не создаёт, лишний логотип не остаётся', async () => {
    const user = await signIn('Мадина')
    const before = (await readdir(uploadDir)).length
    const image = await png()
    const results = await Promise.all([
      submit(user.cookie).attach('logo', image, 'a.png'),
      submit(user.cookie).attach('logo', image, 'b.png'),
    ])
    expect(results.map((r) => r.status).sort()).toEqual([201, 409])
    expect((await readdir(uploadDir)).length).toBe(before + 1)
  })

  it('чужой сайт не может подать заявку от имени вошедшего', async () => {
    const user = await signIn('Мадина')
    const response = await request(app)
      .post('/api/v1/seller-applications')
      .set('Cookie', user.cookie)
      .set('Origin', 'https://evil.example')
      .field('data', form())
    expect(response.status).toBe(403)
  })
})

describe('администратор и магазин', () => {
  it('заявка от админа не принимается, лишних файлов нет', async () => {
    const admin = await signIn('Админ', 'admin')
    const before = (await readdir(uploadDir)).length
    const refused = await submit(admin.cookie).attach('logo', await png(), 'a.png')
    expect(refused.status).toBe(403)
    expect(refused.body.error.code).toBe('ADMIN_CANNOT_SELL')
    expect((await pool.query('SELECT 1 FROM seller_applications')).rowCount).toBe(0)
    expect((await readdir(uploadDir)).length).toBe(before)
  })

  it('если заявитель стал админом, заявку нельзя одобрить, только отклонить', async () => {
    const admin = await signIn('Админ', 'admin')
    const applicant = await signIn('Заявитель')
    const id = (await submit(applicant.cookie).expect(201)).body.data.id as string
    await pool.query("INSERT INTO user_roles (user_id, role) VALUES ($1, 'admin')", [applicant.id])
    expect((await post(`/admin/applications/${id}/approve`, admin.cookie)).status).toBe(403)
    expect((await pool.query('SELECT 1 FROM shops')).rowCount).toBe(0)
    expect((await post(`/admin/applications/${id}/reject`, admin.cookie).send({ reason: 'Вы администратор' })).status).toBe(204)
  })
})

describe('решение админа', () => {
  it('одобрение создаёт магазин, роль, уведомление и запись в журнале — один раз', async () => {
    const admin = await signIn('Админ', 'admin')
    const user = await signIn('Мадина')
    await submit(user.cookie)
    const results = await Promise.all([
      post('/admin/applications/1/approve', admin.cookie),
      post('/admin/applications/1/approve', admin.cookie),
    ])
    expect(results.map((r) => r.status).sort()).toEqual([204, 409])
    expect((await get('/auth/me', user.cookie)).body.data.roles).toContain('seller')
    expect((await pool.query('SELECT slug FROM shops')).rows).toEqual([{ slug: 'guliston-1' }])
    expect((await pool.query('SELECT count(*)::int AS n FROM notifications')).rows[0]).toEqual({ n: 1 })
    expect((await pool.query("SELECT action FROM audit_log WHERE action <> 'admin.request'")).rows).toEqual([
      { action: 'application.approved' },
    ])
    expect((await submit(user.cookie)).status).toBe(409)
  })

  it('отказ требует причину, после него можно подать снова', async () => {
    const admin = await signIn('Админ', 'admin')
    const user = await signIn('Мадина')
    await submit(user.cookie)
    expect((await post('/admin/applications/1/reject', admin.cookie).send({ reason: ' ' })).status).toBe(422)
    expect((await post('/admin/applications/1/reject', admin.cookie).send({ reason: 'Нет адреса' })).status).toBe(204)
    expect((await get('/seller-applications/mine', user.cookie)).body.data).toMatchObject({
      status: 'rejected',
      rejectReason: 'Нет адреса',
    })
    expect((await get('/auth/me', user.cookie)).body.data.roles).not.toContain('seller')
    expect((await submit(user.cookie)).status).toBe(201)
    expect((await post('/admin/applications/99/approve', admin.cookie)).status).toBe(404)
    expect((await post('/admin/applications/abc/approve', admin.cookie)).status).toBe(422)
  })
})

describe('подписка', () => {
  it('два наложившихся продления складываются, оплаченный срок не пропадает', async () => {
    const admin = await signIn('Админ', 'admin')
    const owner = await signIn('Продавец', 'seller')
    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO shops (owner_id, name, slug, category_id, city, address, phone, description)
       VALUES ($1, 'Гулистон', 'guliston', 1, 'Душанбе', 'Рудаки 1', '992900000000', 'о') RETURNING id`,
      [owner.id],
    )
    const shopId = rows[0]?.id ?? ''
    const results = await overlap(pool, (db) => createSellersRepository(db).setSubscription(shopId, admin.id, 30))
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled'])
    const left = await pool.query(
      'SELECT round(extract(epoch FROM max(ends_at) - now()) / 86400)::int AS days FROM subscriptions WHERE shop_id = $1',
      [shopId],
    )
    expect(left.rows).toEqual([{ days: 60 }])
  })
})
