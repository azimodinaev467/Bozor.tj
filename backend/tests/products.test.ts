import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cartSchema, favoritesSchema, productListSchema, productSchema, sellerProductSchema, sitemapSchema, type Role } from '@bozor/shared'
import { Redis } from 'ioredis'
import type pg from 'pg'
import { pino } from 'pino'
import sharp from 'sharp'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app'
import { createPool } from '../src/db/pool'
import { createSessions } from '../src/modules/auth/sessions'
import { createTestDatabase } from './helpers/database'
import { databaseIdle } from './helpers/idle'

const ORIGIN = 'http://localhost:3000'
let pool: pg.Pool
let redis: Redis
let app: ReturnType<typeof createApp>
let uploadDir: string
let image: Buffer

beforeAll(async () => {
  const database = await createTestDatabase('bozor_test_products')
  database.migrate('up')
  const logger = pino({ level: 'silent' })
  pool = createPool(database.url, logger)
  const redisUrl = new URL(process.env.REDIS_URL ?? 'redis://localhost:6379')
  redisUrl.pathname = '/12'
  redis = new Redis(redisUrl.toString())
  uploadDir = await mkdtemp(join(tmpdir(), 'bozor-photos-'))
  image = await sharp({ create: { width: 1600, height: 1600, channels: 3, background: '#c48b58' } })
    .jpeg()
    .toBuffer()
  app = createApp({
    pool,
    redis,
    logger,
    uploadDir,
    corsOrigin: ORIGIN,
    codeSecret: 'test-secret-test-secret-test-secret',
    production: false,
    trustProxy: '127.0.0.1, ::1',
    sms: { send: async () => ({ msgId: null }) },
  })
})
afterAll(async () => {
  await redis?.quit()
  await pool?.end()
  if (uploadDir) await rm(uploadDir, { recursive: true, force: true })
})

interface Person {
  id: string
  cookie: string
}
let phone = 900000000
let admin: Person, seller: Person, rival: Person, buyer: Person
let shopId: string

async function signIn(...roles: Role[]): Promise<Person> {
  const { rows } = await pool.query<{ id: string }>(
    "INSERT INTO users (name, phone, password_hash) VALUES ('Тест', $1, 'x') RETURNING id",
    [`992${++phone}`],
  )
  const id = rows[0]?.id ?? ''
  for (const role of ['buyer', ...roles]) await pool.query('INSERT INTO user_roles (user_id, role) VALUES ($1, $2)', [id, role])
  return { id, cookie: `sid=${await createSessions(redis).create(id, roles.includes('admin') ? { mfa: false } : undefined)}` }
}

async function openShop(owner: Person, name: string, slug: string) {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO shops (owner_id, name, slug, category_id, city, address, phone, description)
     VALUES ($1, $2, $3, 1, 'Душанбе', 'Рудаки 1', '992900000000', 'Описание магазина') RETURNING id`,
    [owner.id, name, slug],
  )
  return rows[0]?.id ?? ''
}

const get = (path: string, who?: Person) =>
  request(app)
    .get(`/api/v1${path}`)
    .set('Cookie', who?.cookie ?? '')
const send = (method: 'post' | 'patch' | 'delete', path: string, who?: Person) => {
  const agent = request(app)
  return agent[method](`/api/v1${path}`)
    .set('Origin', ORIGIN)
    .set('Cookie', who?.cookie ?? '')
}
const subscribe = (id: string) => send('post', `/admin/shops/${id}/subscription`, admin)

const data = (patch: object = {}) =>
  JSON.stringify({
    title: 'Плов с говядиной',
    description: 'Домашний плов, порция 400 г',
    categoryId: '5',
    price: '50',
    discount: '',
    stock: '10',
    ...patch,
  })
const publish = (who: Person, patch?: object) =>
  send('post', '/seller/products', who).field('data', data(patch)).attach('photos', image, 'a.jpg')
const list = async (query = '') => productListSchema.parse((await get(`/products${query}`)).body.data)
const titles = async (query = '') => (await list(query)).items.map((item) => item.title)

beforeEach(async () => {
  await redis.flushdb()
  await databaseIdle(pool)
  await pool.query('TRUNCATE users, shops, products, audit_log, subscriptions RESTART IDENTITY CASCADE')
  ;[admin, seller, rival, buyer] = [await signIn('admin'), await signIn('seller'), await signIn('seller'), await signIn()]
  shopId = await openShop(seller, 'Вкусный дом', 'vkusnyi-dom')
  const rivalShop = await openShop(rival, 'Соседи', 'sosedi')
  await subscribe(shopId)
  await subscribe(rivalShop)
})

describe('объявление', () => {
  it('сразу видно в своей категории, в поиске, в магазине и на странице товара', async () => {
    const created = await publish(seller, { discount: '10' })
    expect(created.status).toBe(201)
    const id = created.body.data.id as string

    for (const query of ['', '?category=eda', '?q=ПЛОВ', '?q=порция', '?shop=vkusnyi-dom', '?tab=new', '?tab=sale'])
      expect(await titles(query), query).toEqual(['Плов с говядиной'])
    for (const query of ['?category=odezhda', '?category=net-takoy', '?q=телефон', '?shop=sosedi', '?tab=hits', '?max=10'])
      expect(await titles(query), query).toEqual([])

    const product = productSchema.parse((await get(`/products/${id}`)).body.data)
    expect(product).toMatchObject({ price: 45, oldPrice: 50, stock: 10, categorySlug: 'eda', shopSlug: 'vkusnyi-dom' })
    const photo = await request(app).get(product.photos[0] ?? '')
    expect(photo.headers['content-type']).toBe('image/webp')
    expect((await get('/shops/vkusnyi-dom')).body.data).toMatchObject({ name: 'Вкусный дом' })
    expect((await get('/shops/vkusnyi-dom')).body.data.phone).toBeUndefined()
  })

  it('знаки % и _ в поиске ищутся буквально, а мусор в адресе не ломает выдачу', async () => {
    await publish(seller)
    expect(await titles('?q=%25')).toEqual([])
    expect(await titles('?q=_')).toEqual([])
    expect(await titles('?max=abc&page=-1&sort=x')).toEqual(['Плов с говядиной'])
  })

  it('без подписки не создаётся, а при отключении скрывается, но не удаляется', async () => {
    const id = (await publish(seller)).body.data.id as string
    await send('delete', `/admin/shops/${shopId}/subscription`, admin)
    expect(await titles()).toEqual([])
    expect((await get(`/products/${id}`)).status).toBe(404)
    const refused = await publish(seller)
    expect(refused.status).toBe(403)
    expect(refused.body.error.code).toBe('NO_SUBSCRIPTION')
    expect(refused.body.error.message).toContain('Подписку включает администратор')
    expect((await get('/seller/products', seller)).body.data.items).toHaveLength(1)
    await subscribe(shopId)
    expect(await titles()).toHaveLength(1)
  })

  it('продление прибавляется к остатку срока и пишется в журнал', async () => {
    await subscribe(shopId)
    const until = new Date((await get('/seller/shop', seller)).body.data.subscriptionUntil)
    expect((until.getTime() - Date.now()) / 86_400_000).toBeGreaterThan(59)
    expect((await pool.query("SELECT count(*)::int AS n FROM audit_log WHERE action = 'subscription.granted'")).rows[0]).toEqual({ n: 3 })
    expect((await pool.query('SELECT count(*)::int AS n FROM subscription_plans')).rows[0]).toEqual({ n: 1 })
  })

  it('не принимает неверные поля и не картинку, лишних файлов не остаётся', async () => {
    const before = (await readdir(uploadDir)).length
    for (const patch of [{ price: '0' }, { discount: '99' }, { stock: '-1' }, { categoryId: '999' }, { title: '' }])
      expect((await publish(seller, patch)).status, JSON.stringify(patch)).toBe(422)
    expect((await send('post', '/seller/products', seller).field('data', data())).status).toBe(422)
    const mixed = await publish(seller).attach('photos', Buffer.from('<svg/>'), 'b.png')
    expect(mixed.status).toBe(422)
    expect((await readdir(uploadDir)).length).toBe(before)
    expect(await titles()).toEqual([])
  })

  it('владелец меняет товар и фото, старые файлы удаляются', async () => {
    const id = (await publish(seller, { discount: '20' })).body.data.id as string
    const files = (await readdir(uploadDir)).length
    const own = sellerProductSchema.parse((await get(`/seller/products/${id}`, seller)).body.data)
    expect(own).toMatchObject({ price: 50, discount: 20, finalPrice: 40 })
    const updated = await send('patch', `/seller/products/${id}`, seller)
      .field('data', data({ title: 'Плов праздничный', stock: '', categoryId: '4' }))
      .attach('photos', image, 'c.jpg')
    expect(updated.status).toBe(204)
    expect((await readdir(uploadDir)).length).toBe(files)
    expect(await titles('?category=sport')).toEqual(['Плов праздничный'])
    expect(await titles('?category=eda')).toEqual([])
    expect((await send('delete', `/seller/products/${id}`, seller)).status).toBe(204)
    expect(await titles()).toEqual([])
    expect((await get('/seller/products', seller)).body.data.items).toEqual([])
  })
})

describe('чужой товар менять нельзя', () => {
  it('гость, покупатель, другой продавец и админ не могут изменить и удалить', async () => {
    const id = (await publish(seller)).body.data.id as string
    const files = await readdir(uploadDir)
    for (const [who, expected] of [
      [undefined, 401],
      [buyer, 403],
      [rival, 404],
      [admin, 403],
    ] as const) {
      const edit = await send('patch', `/seller/products/${id}`, who)
        .field('data', data({ title: 'Взлом' }))
        .attach('photos', image, 'x.jpg')
      expect(edit.status).toBe(expected)
      expect((await send('delete', `/seller/products/${id}`, who)).status).toBe(expected)
      expect((await get(`/seller/products/${id}`, who)).status).toBe(expected)
    }
    expect(await titles()).toEqual(['Плов с говядиной'])
    expect(await readdir(uploadDir)).toEqual(files)
    expect((await get('/seller/products', rival)).body.data.items).toEqual([])
  })

  it('покупатель не создаёт объявления и не управляет подписками', async () => {
    expect((await publish(buyer)).status).toBe(403)
    expect((await get('/admin/shops', seller)).status).toBe(403)
    expect((await send('post', `/admin/shops/${shopId}/subscription`, seller)).status).toBe(403)
    expect((await send('delete', `/admin/shops/${shopId}/subscription`, buyer)).status).toBe(403)
    expect((await subscribe('999')).status).toBe(404)
  })
})

describe('поисковики и ссылки', () => {
  it('в sitemap только видимые товары и магазины; скрытый и удалённый исчезают и дают 404', async () => {
    const map = async () => sitemapSchema.parse((await get('/sitemap')).body.data)
    const id = (await publish(seller)).body.data.id as string
    expect((await map()).products.map((p) => p.id)).toEqual([id])
    expect((await map()).shops.map((s) => s.slug).sort()).toEqual(['sosedi', 'vkusnyi-dom'])

    await send('delete', `/admin/shops/${shopId}/subscription`, admin)
    expect(await map()).toEqual({ products: [], shops: [{ slug: 'sosedi' }] })
    expect((await get(`/products/${id}`)).status).toBe(404)

    await subscribe(shopId)
    await send('delete', `/seller/products/${id}`, seller)
    expect((await map()).products).toEqual([])
    expect((await get(`/products/${id}`)).status).toBe(404)
  })

  it('фото для предпросмотра ссылки отдаётся в JPEG', async () => {
    const id = (await publish(seller)).body.data.id as string
    const product = productSchema.parse((await get(`/products/${id}`)).body.data)
    const name = product.photos[0]?.split('/').pop()?.replace('.webp', '')
    const jpeg = await get(`/uploads/og/${name}.jpg`)
    expect(jpeg.status).toBe(200)
    expect(jpeg.headers['content-type']).toBe('image/jpeg')
    expect((await get('/uploads/og/00000000-0000-0000-0000-000000000000.jpg')).status).toBe(404)
    expect((await get('/uploads/og/..%2F..%2F.env.jpg')).status).toBe(404)
  })
})

describe('поиск', () => {
  const search = (address: string, path = '/products?q=a') => get(path).set('X-Forwarded-For', address)

  it('не больше 60 поисков в минуту с одного адреса, другим и обычному каталогу это не мешает', async () => {
    for (let i = 0; i < 60; i++) await search('203.0.113.9').expect(200)
    await search('203.0.113.9').expect(429)
    await search('203.0.113.9', '/products').expect(200)
    await search('203.0.113.10').expect(200)
  })
})

describe('мусорный ввод', () => {
  it('нулевой символ в поиске, адресе и тексте — отказ, а не ошибка сервера', async () => {
    for (const path of ['/products?q=%00', '/products?category=%00', '/products?shop=%00', '/shops/%00'])
      expect((await get(path)).status, path).toBe(400)
  })

  it('оборванная форма — отказ, а не ошибка сервера', async () => {
    const broken = await request(app)
      .post('/api/v1/seller/products')
      .set('Origin', ORIGIN)
      .set('Cookie', seller.cookie)
      .set('Content-Type', 'multipart/form-data; boundary=x')
      .send('--x\r\nbroken')
    expect(broken.status).toBe(400)
  })
})

describe('корзина и избранное', () => {
  const cart = async (who: Person) => cartSchema.parse((await get('/cart', who)).body.data)
  const favorites = async (who: Person) => favoritesSchema.parse((await get('/me/favorites', who)).body.data)
  const put = (path: string, who?: Person) => {
    const call = request(app)
      .put(`/api/v1${path}`)
      .set('Cookie', who?.cookie ?? '')
    return call.set('Origin', ORIGIN)
  }

  it('добавляет, меняет количество в пределах остатка и убирает', async () => {
    const id = (await publish(seller, { stock: '2' })).body.data.id as string
    expect((await send('post', `/cart/${id}`, buyer)).status).toBe(204)
    expect((await send('post', `/cart/${id}`, buyer)).status).toBe(204)
    expect((await send('post', `/cart/${id}`, buyer)).body.error.code).toBe('OUT_OF_STOCK')
    expect((await put(`/cart/${id}`, buyer).send({ qty: 3 })).status).toBe(409)
    expect((await put(`/cart/${id}`, buyer).send({ qty: 0 })).status).toBe(422)
    expect((await put(`/cart/${id}`, buyer).send({ qty: 1 })).status).toBe(204)
    expect(await cart(buyer)).toMatchObject([{ id, qty: 1, stock: 2, price: 50 }])
    expect((await send('delete', `/cart/${id}`, buyer)).status).toBe(204)
    expect(await cart(buyer)).toEqual([])
  })

  it('одновременные добавления не превышают остаток', async () => {
    const id = (await publish(seller, { stock: '3' })).body.data.id as string
    const results = await Promise.all(Array.from({ length: 8 }, () => send('post', `/cart/${id}`, buyer)))
    expect(results.filter((r) => r.status === 204)).toHaveLength(3)
    expect((await cart(buyer))[0]?.qty).toBe(3)
  })

  it('чужие корзина и избранное не видны и не меняются', async () => {
    const id = (await publish(seller)).body.data.id as string
    await send('post', `/cart/${id}`, buyer)
    await put(`/me/favorites/${id}`, buyer)
    await put(`/me/favorites/${id}`, buyer)
    expect(await favorites(buyer)).toHaveLength(1)
    expect(await cart(rival)).toEqual([])
    await send('delete', `/cart/${id}`, rival)
    await send('delete', `/me/favorites/${id}`, rival)
    expect([(await cart(buyer)).length, (await favorites(buyer)).length]).toEqual([1, 1])
    await send('delete', `/me/favorites/${id}`, buyer)
    expect(await favorites(buyer)).toEqual([])
  })

  it('гость получает 401, скрытый и неизвестный товар — 404', async () => {
    const id = (await publish(seller)).body.data.id as string
    for (const path of ['/cart', '/me/favorites']) expect((await get(path)).status, path).toBe(401)
    expect((await send('post', `/cart/${id}`)).status).toBe(401)
    expect((await put(`/me/favorites/${id}`)).status).toBe(401)
    await send('post', `/cart/${id}`, buyer)
    await send('delete', `/admin/shops/${shopId}/subscription`, admin)
    expect(await cart(buyer)).toEqual([])
    expect((await send('post', `/cart/${id}`, buyer)).status).toBe(404)
    expect((await put('/me/favorites/999999', buyer)).status).toBe(404)
    expect((await send('post', '/cart/abc', buyer)).status).toBe(404)
  })
})
