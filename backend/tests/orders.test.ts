import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readdir, rm, utimes, writeFile } from 'node:fs/promises'
import { request as httpRequest, type IncomingMessage } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  adminOrderSchema,
  adminPayoutSchema,
  adminReviewSchema,
  balanceSchema,
  productSchema,
  reviewSchema,
  buyerOrderSchema,
  checkoutPreviewSchema,
  complaintSchema,
  conversationSchema,
  createdSchema,
  messageSchema,
  notificationMessage,
  SOCKET_PATH,
  ticketOrderSchema,
  unreadSchema,
  qrSchema,
  pageSchema,
  paymentSchema,
  sellerOrderSchema,
  type Role,
} from '@bozor/shared'
import { Redis } from 'ioredis'
import type pg from 'pg'
import { pino } from 'pino'
import { io as connect, type Socket } from 'socket.io-client'
import sharp from 'sharp'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, createOrderServices, type AppDeps } from '../src/app'
import { createAlerts } from '../src/modules/alerts/alerts'
import { createUploadCleanup } from '../src/modules/uploads/cleanup'
import { createPool } from '../src/db/pool'
import { createRedis } from '../src/db/redis'
import { createSessions, sessionId } from '../src/modules/auth/sessions'
import { createMoneyService } from '../src/modules/money/money'
import { createRealtime } from '../src/modules/chat/realtime'
import { videoType } from '../src/modules/uploads/media'
import { isPlayableVideo } from '../src/modules/uploads/video'
import type { PushSender } from '../src/modules/push/push.sender'
import { createTestDatabase } from './helpers/database'
import { databaseIdle } from './helpers/idle'
import { overlap } from './helpers/overlap'

const ORIGIN = 'http://localhost:3000'
let pool: pg.Pool
let redis: Redis
let app: ReturnType<typeof createApp>
let deps: AppDeps
let uploadDir: string

const sms: { phone: string; text: string }[] = []
const pushed: { endpoint: string; body: string; action?: { title: string; url: string } }[] = []
const push: PushSender = {
  publicKey: 'test-key',
  async send(target, message) {
    if (target.endpoint.endsWith('/gone')) return 'gone'
    pushed.push({ endpoint: target.endpoint, body: message.body, action: message.action })
    return 'sent'
  },
}

beforeAll(async () => {
  const database = await createTestDatabase('bozor_test_orders')
  database.migrate('up')
  const logger = pino({ level: 'silent' })
  pool = createPool(database.url, logger)
  const redisUrl = new URL(process.env.REDIS_URL ?? 'redis://localhost:6379')
  redisUrl.pathname = '/10'
  redis = new Redis(redisUrl.toString())
  uploadDir = await mkdtemp(join(tmpdir(), 'bozor-media-'))
  deps = {
    pool,
    redis,
    logger,
    uploadDir,
    corsOrigin: ORIGIN,
    codeSecret: 'test-secret-test-secret-test-secret',
    production: false,
    testPayments: true,
    smsPowBits: 0,
    push,
    sms: {
      send: async ({ phone, text }) => {
        sms.push({ phone, text })
        return { msgId: null }
      },
    },
  }
  app = createApp({ ...deps, trustProxy: '127.0.0.1, ::1' })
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
interface Shop {
  owner: Person
  id: string
  product: string
}
let phone = 900000000
let buyer: Person, other: Person, food: Shop, tech: Shop

async function signIn(...roles: Role[]): Promise<Person> {
  const { rows } = await pool.query<{ id: string }>(
    "INSERT INTO users (name, phone, password_hash) VALUES ('Тест', $1, 'x') RETURNING id",
    [`992${++phone}`],
  )
  const id = rows[0]?.id ?? ''
  for (const role of ['buyer', ...roles]) await pool.query('INSERT INTO user_roles (user_id, role) VALUES ($1, $2)', [id, role])
  return { id, cookie: `sid=${await createSessions(redis).create(id, roles.includes('admin') ? { mfa: false } : undefined)}` }
}

// Магазин с подпиской, доставкой за deliveryPrice и одним товаром.
async function openShop(name: string, price: number, stock: number, deliveryPrice: number): Promise<Shop> {
  const owner = await signIn('seller')
  const shop = await pool.query<{ id: string }>(
    `INSERT INTO shops (owner_id, name, slug, category_id, city, address, phone, description)
     VALUES ($1, $2, $3, 1, 'Душанбе', 'Рудаки 1', '992900000000', 'о') RETURNING id`,
    [owner.id, name, `shop-${owner.id}`],
  )
  const id = shop.rows[0]?.id ?? ''
  await pool.query(
    "INSERT INTO subscriptions (shop_id, plan_id, status, starts_at, ends_at) SELECT $1, id, 'active', now(), now() + interval '30 days' FROM subscription_plans LIMIT 1",
    [id],
  )
  await pool.query("INSERT INTO delivery_options (shop_id, type, price, areas) VALUES ($1, 'delivery', $2, 'Сино')", [id, deliveryPrice])
  await pool.query("INSERT INTO delivery_options (shop_id, type) VALUES ($1, 'pickup')", [id])
  const product = await pool.query<{ id: string }>(
    "INSERT INTO products (shop_id, category_id, title, description, price, stock) VALUES ($1, 1, $2, 'описание товара', $3, $4) RETURNING id",
    [id, `Товар ${name}`, price, stock],
  )
  return { owner, id, product: product.rows[0]?.id ?? '' }
}

beforeEach(async () => {
  await redis.flushdb()
  await databaseIdle(pool)
  await pool.query('TRUNCATE users, audit_log, payment_events RESTART IDENTITY CASCADE')
  await pool.query(
    "INSERT INTO subscription_plans (name, price, period_days) SELECT 'Тест', 1, 30 WHERE NOT EXISTS (SELECT 1 FROM subscription_plans)",
  )
  sms.length = 0
  pushed.length = 0
  buyer = await signIn()
  other = await signIn()
  food = await openShop('Еда', 10.1, 5, 0)
  tech = await openShop('Техника', 100, 1, 15)
})

const get = (path: string, who?: Person) =>
  request(app)
    .get(`/api/v1${path}`)
    .set('Cookie', who?.cookie ?? '')
const post = (path: string, who?: Person, body?: object) =>
  request(app)
    .post(`/api/v1${path}`)
    .set('Origin', ORIGIN)
    .set('Cookie', who?.cookie ?? '')
    .send(body)
const addToCart = (who: Person, product: string) => post(`/cart/${product}`, who).expect(204)

const contact = { name: 'Покупатель', phone: '900000001', address: 'ул. Сомони, 5' }
const checkout = (who: Person, choices: [Shop, 'delivery' | 'pickup'][], expectedTotal: number, key: string = randomUUID()) =>
  post('/checkout', who, {
    key,
    choices: choices.map(([shop, type]) => ({ shopId: shop.id, type })),
    contact,
    expectedTotal,
  })
const stock = async (shop: Shop) => (await pool.query('SELECT stock FROM products WHERE id = $1', [shop.product])).rows[0].stock as number
const orders = async (who: Person) => pageSchema(buyerOrderSchema).parse((await get('/orders', who)).body.data).items
const sellerOrders = async (shop: Shop) => pageSchema(sellerOrderSchema).parse((await get('/seller/orders', shop.owner)).body.data).items

// Оплаченный заказ из одного магазина.
async function paidOrder(shop: Shop, who: Person = buyer) {
  await addToCart(who, shop.product)
  const price = shop === food ? 10.1 : 100
  const delivery = shop === food ? 0 : 15
  const created = paymentSchema.parse((await checkout(who, [[shop, 'delivery']], price + delivery).expect(201)).body.data)
  await post(`/checkout/${created.checkoutId}/test-pay`, who).expect(200)
  const list = await orders(who)
  return { checkoutId: created.checkoutId, id: list[0]?.id ?? '' }
}
const confirm = (shop: Shop, id: string) => post(`/seller/orders/${id}/confirm`, shop.owner).expect(204)
const qrOf = async (id: string, who: Person = buyer) => qrSchema.parse((await get(`/orders/${id}/qr`, who).expect(200)).body.data).token
const orderOf = async (id: string) => buyerOrderSchema.parse((await get(`/orders/${id}`, buyer)).body.data)

describe('оформление и оплата', () => {
  it('одна оплата, отдельный заказ на каждый магазин со своей доставкой', async () => {
    await addToCart(buyer, food.product)
    await addToCart(buyer, food.product)
    await addToCart(buyer, tech.product)
    const preview = checkoutPreviewSchema.parse((await get('/checkout/preview', buyer)).body.data)
    expect(preview.shops.map((s) => [s.shopName, s.subtotal, s.options.find((o) => o.type === 'delivery')?.price])).toEqual([
      ['Еда', 20.2, 0],
      ['Техника', 100, 15],
    ])
    const created = await checkout(
      buyer,
      [
        [food, 'pickup'],
        [tech, 'delivery'],
      ],
      135.2,
    ).expect(201)
    const payment = paymentSchema.parse(created.body.data)
    expect(payment).toMatchObject({ total: 135.2, status: 'pending', test: true })
    expect([await stock(food), await stock(tech)]).toEqual([3, 0])

    await post(`/checkout/${payment.checkoutId}/test-pay`, buyer).expect(200)
    const list = await orders(buyer)
    expect(list.map((o) => [o.shopName, o.status, o.total, o.deliveryType])).toEqual([
      ['Техника', 'paid', 115, 'delivery'],
      ['Еда', 'paid', 20.2, 'pickup'],
    ])
    expect((await get('/cart', buyer)).body.data).toEqual([])
    expect(await sellerOrders(food)).toHaveLength(1)
    expect((await sellerOrders(food))[0]?.contact.address).toBe('')
  })

  it('не принимает изменившуюся сумму, доставку без адреса и чужой способ получения', async () => {
    await addToCart(buyer, tech.product)
    expect((await checkout(buyer, [[tech, 'delivery']], 100)).body.error.code).toBe('PRICE_CHANGED')
    await pool.query('UPDATE products SET price = 120 WHERE id = $1', [tech.product])
    expect((await checkout(buyer, [[tech, 'delivery']], 115)).status).toBe(409)
    const noAddress = await post('/checkout', buyer, {
      key: randomUUID(),
      choices: [{ shopId: tech.id, type: 'delivery' }],
      contact: { ...contact, address: '' },
      expectedTotal: 135,
    })
    expect(noAddress.status).toBe(422)
    expect((await checkout(buyer, [[food, 'pickup']], 120)).status).toBe(422)
    expect(await stock(tech)).toBe(1)
    expect((await pool.query('SELECT 1 FROM orders')).rowCount).toBe(0)
  })

  it('без подписки магазина товар не купить', async () => {
    await addToCart(buyer, tech.product)
    await pool.query("UPDATE subscriptions SET ends_at = now() - interval '1 minute', starts_at = now() - interval '2 days'")
    expect((await checkout(buyer, [[tech, 'delivery']], 115)).body.error.code).toBe('EMPTY_CART')
  })

  it('последний товар не купят двое одновременно', async () => {
    await addToCart(buyer, tech.product)
    await addToCart(other, tech.product)
    const results = await Promise.all([checkout(buyer, [[tech, 'delivery']], 115), checkout(other, [[tech, 'delivery']], 115)])
    expect(results.map((r) => r.status).sort()).toEqual([201, 409])
    expect(results.find((r) => r.status === 409)?.body.error.code).toBe('OUT_OF_STOCK')
    expect(await stock(tech)).toBe(0)
  })

  it('двойное нажатие и повтор оплаты ничего не удваивают', async () => {
    await addToCart(buyer, food.product)
    const key = randomUUID()
    const [first, second] = await Promise.all([
      checkout(buyer, [[food, 'pickup']], 10.1, key),
      checkout(buyer, [[food, 'pickup']], 10.1, key),
    ])
    expect(first.body.data.checkoutId).toBe(second.body.data.checkoutId)
    expect(await stock(food)).toBe(4)
    const id = first.body.data.checkoutId as string
    await Promise.all([post(`/checkout/${id}/test-pay`, buyer), post(`/checkout/${id}/test-pay`, buyer)])
    await post(`/checkout/${id}/test-pay`, buyer).expect(200)
    expect((await pool.query("SELECT 1 FROM notifications WHERE type = 'order.new'")).rowCount).toBe(1)
    expect((await pool.query('SELECT 1 FROM payments')).rowCount).toBe(1)
  })

  it('одновременные запросы создают один платёж', async () => {
    await addToCart(buyer, food.product)
    const key = randomUUID()
    // Запись платежей задерживается, чтобы оба запроса гарантированно столкнулись на этом шаге.
    const blocker = await pool.connect()
    try {
      await blocker.query('BEGIN')
      await blocker.query('LOCK TABLE payments IN SHARE MODE')
      const both = Promise.all([1, 2].map(() => checkout(buyer, [[food, 'pickup']], 10.1, key)))
      await vi.waitFor(async () => {
        const waiting = await pool.query("SELECT 1 FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'")
        expect(waiting.rowCount).toBe(2)
      })
      await blocker.query('COMMIT')
      expect((await both).map((r) => r.status)).toEqual([201, 201])
    } finally {
      await blocker.query('ROLLBACK')
      blocker.release()
    }
    expect((await pool.query('SELECT 1 FROM payments')).rowCount).toBe(1)
  })

  it('товар держится 15 минут, а после пяти неоплаченных заказов за сутки больше не резервируется', async () => {
    await paidOrder(food) // оплаченный в счёт не идёт
    await addToCart(buyer, food.product)
    for (let i = 0; i < 5; i++) {
      const created = paymentSchema.parse((await checkout(buyer, [[food, 'pickup']], 10.1).expect(201)).body.data)
      const minutes = (Date.parse(created.expiresAt) - Date.now()) / 60_000
      expect(minutes).toBeGreaterThan(14)
      expect(minutes).toBeLessThanOrEqual(15.1)
    }
    const refused = await checkout(buyer, [[food, 'pickup']], 10.1).expect(429)
    expect(refused.body.error.code).toBe('TOO_MANY_UNPAID')
    // Отказ не снимает и не добавляет резерв: держится только последний.
    expect(await stock(food)).toBe(3)
  })

  it('неоплаченный резерв возвращает товар на склад', async () => {
    await addToCart(buyer, tech.product)
    await checkout(buyer, [[tech, 'delivery']], 115).expect(201)
    await pool.query("UPDATE checkouts SET expires_at = now() - interval '1 second'")
    await createOrderServices(deps).orders.sweep()
    await createOrderServices(deps).orders.sweep()
    expect(await stock(tech)).toBe(1)
    expect(await orders(buyer)).toEqual([])
  })

  it('оплата после конца резерва проходит, если товар есть, иначе деньги возвращаются', async () => {
    await addToCart(buyer, tech.product)
    const id = (await checkout(buyer, [[tech, 'delivery']], 115).expect(201)).body.data.checkoutId as string
    await pool.query("UPDATE checkouts SET expires_at = now() - interval '1 second'")
    await createOrderServices(deps).orders.sweep()
    await paidOrder(tech, other) // последний товар забрал другой

    const late = await post(`/checkout/${id}/test-pay`, buyer).expect(200)
    expect(late.body.data.status).toBe('refund_required')
    expect((await orders(buyer))[0]).toMatchObject({ status: 'refunded' })
    expect((await pool.query('SELECT amount, status FROM refunds')).rows).toEqual([{ amount: '115.00', status: 'done' }])
    expect(await stock(tech)).toBe(0)
  })

  it('без настройки TEST_PAYMENTS тестовой оплаты нет и в разработке', async () => {
    const plain = createApp({ ...deps, testPayments: false })
    const cookie = `sid=${await createSessions(redis).create(buyer.id)}`
    const button = await request(plain).post('/api/v1/checkout/1/test-pay').set('Origin', ORIGIN).set('Cookie', cookie)
    expect(button.status).toBe(404)
  })

  it('в production тестовой оплаты нет', async () => {
    const live = createApp({ ...deps, production: true })
    const cookie = `__Host-sid=${await createSessions(redis).create(buyer.id)}`
    await addToCart(buyer, food.product)
    const refused = await request(live)
      .post('/api/v1/checkout')
      .set('Origin', ORIGIN)
      .set('Cookie', cookie)
      .send({ key: randomUUID(), choices: [{ shopId: food.id, type: 'pickup' }], contact, expectedTotal: 10.1 })
    expect(refused.status).toBe(503)
    const button = await request(live).post('/api/v1/checkout/1/test-pay').set('Origin', ORIGIN).set('Cookie', cookie)
    expect(button.status).toBe(404)
    expect(await stock(food)).toBe(5)
  })
})

describe('приём файлов', () => {
  // Семь фото — больше, чем принимает разбор формы: раз ответ не про них, до разбора не дошло.
  const attach = (path: string, who: Person) => {
    let call = request(app).post(`/api/v1${path}`).set('Origin', ORIGIN).set('Cookie', who.cookie)
    for (let i = 0; i < 7; i++) call = call.attach('photos', Buffer.from('x'), `${i}.jpg`)
    return call
  }

  it('в чужой заказ и чужой чат файлы не принимаются вовсе', async () => {
    const { id } = await paidOrder(food)
    const chat = (await post('/conversations', buyer, { orderId: id }).expect(200)).body.data.id as string
    for (const path of [`/orders/${id}/complaint`, `/orders/999999/complaint`, `/orders/${id}/items/1/review`])
      expect((await attach(path, other)).status, path).toBe(404)
    expect((await attach(`/conversations/${chat}/messages`, other)).status).toBe(404)
    expect((await attach(`/orders/${id}/complaint`, buyer)).body.error.code).toBe('TOO_MANY_FILES')
  })

  it('в час от одного аккаунта принимается не больше 500 МБ', async () => {
    await redis.set(`limit:upload-bytes:${buyer.id}`, 500 * 1024 * 1024 - 100, 'EX', 3600)
    expect((await attach('/conversations/support', buyer)).status).toBe(429)
  })

  it('слишком большой запрос отклоняется по заголовку, не дожидаясь файлов', async () => {
    const server = app.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const headers = {
      Origin: ORIGIN,
      Cookie: buyer.cookie,
      'Content-Type': 'multipart/form-data; boundary=x',
      'Content-Length': String(77 * 1024 * 1024),
    }
    const { port } = server.address() as AddressInfo
    const call = httpRequest({ host: '127.0.0.1', port, method: 'POST', path: '/api/v1/conversations/support', headers })
    // Заголовки ушли, а тело не отправлено: ответ приходит всё равно.
    call.flushHeaders()
    const [response] = (await once(call, 'response')) as [IncomingMessage]
    expect(response.statusCode).toBe(413)
    call.destroy()
    server.close()
  })
})

describe('доступ', () => {
  it('чужие платежи и заказы не видны и не меняются', async () => {
    const { id, checkoutId } = await paidOrder(food)
    for (const path of [`/orders/${id}`, `/checkout/${checkoutId}`]) {
      expect((await get(path)).status, path).toBe(401)
      expect((await get(path, other)).status, path).toBe(404)
    }
    expect((await post(`/orders/${id}/cancel`, other)).status).toBe(404)
    expect((await post(`/checkout/${checkoutId}/test-pay`, other)).status).toBe(404)
    for (const action of ['confirm', 'arrived', 'cancel']) {
      const path = `/seller/orders/${id}/${action}`
      const body = { reason: 'нет' }
      expect((await post(path, buyer, body)).status, action).toBe(403)
      expect((await post(path, tech.owner, body)).status, action).toBe(404)
    }
    expect(await sellerOrders(tech)).toEqual([])
    expect((await orders(buyer))[0]?.status).toBe('paid')
  })
})

describe('свой магазин', () => {
  it('продавец не добавит и не купит свой товар, чужой купит', async () => {
    const own = food.owner
    for (const attempt of [
      request(app).post(`/api/v1/cart/${food.product}`),
      request(app).put(`/api/v1/cart/${food.product}`).send({ qty: 2 }),
    ]) {
      const refused = await attempt.set('Cookie', own.cookie).set('Origin', ORIGIN)
      expect(refused.status).toBe(403)
      expect(refused.body.error.code).toBe('OWN_PRODUCT')
    }

    // Даже если товар как-то оказался в корзине, заказ по нему не создаётся.
    await pool.query('INSERT INTO cart_items (user_id, product_id, qty) VALUES ($1, $2, 1)', [own.id, food.product])
    const cart = await request(app).get('/api/v1/cart').set('Cookie', own.cookie)
    expect(cart.body.data).toEqual([])
    const preview = await request(app).get('/api/v1/checkout/preview').set('Cookie', own.cookie)
    expect(preview.body.data.shops).toEqual([])
    const checkout = await request(app)
      .post('/api/v1/checkout')
      .set('Cookie', own.cookie)
      .set('Origin', ORIGIN)
      .send({
        key: randomUUID(),
        choices: [{ shopId: food.id, type: 'pickup' }],
        contact: { name: 'Тест', phone: '900000000', address: '' },
        expectedTotal: 45,
      })
    expect(checkout.status).toBe(422)
    expect(checkout.body.error.code).toBe('EMPTY_CART')
    const orders = await pool.query('SELECT 1 FROM orders WHERE buyer_id = $1', [own.id])
    expect(orders.rowCount).toBe(0)

    const other = await request(app).post(`/api/v1/cart/${tech.product}`).set('Cookie', own.cookie).set('Origin', ORIGIN)
    expect(other.status).toBe(204)
  })

  it('отзыв на товар своего магазина не принимает база', async () => {
    const order = await pool.query<{ id: string }>(
      'INSERT INTO checkouts (user_id, total, idempotency_key, expires_at) VALUES ($1, 1, gen_random_uuid(), now()) RETURNING id',
      [buyer.id],
    )
    const created = await pool.query<{ id: string }>(
      "INSERT INTO orders (checkout_id, shop_id, buyer_id, subtotal, delivery_price, delivery_type, delivery_address) VALUES ($1, $2, $3, 1, 0, 'pickup', '{}') RETURNING id",
      [order.rows[0]?.id, food.id, buyer.id],
    )
    const item = await pool.query<{ id: string }>(
      "INSERT INTO order_items (order_id, product_id, title, price, qty) VALUES ($1, $2, 'т', 1, 1) RETURNING id",
      [created.rows[0]?.id, food.product],
    )
    const review = (userId: string) =>
      pool.query('INSERT INTO reviews (order_item_id, product_id, user_id, rating) VALUES ($1, $2, $3, 5)', [
        item.rows[0]?.id,
        food.product,
        userId,
      ])
    await expect(review(food.owner.id)).rejects.toThrow('review of own shop')
    await expect(review(buyer.id)).resolves.toBeDefined()
  })
})

describe('получение по QR', () => {
  it('QR есть только у покупателя, чужой магазин и повтор не принимаются', async () => {
    const { id } = await paidOrder(food)
    expect((await get(`/orders/${id}/qr`, buyer)).status).toBe(409)
    await confirm(food, id)
    expect((await post(`/seller/orders/${id}/deliver`, food.owner, { code: '123456' })).status).toBe(404)
    expect((await orderOf(id)).qrAvailable).toBe(true)
    const token = await qrOf(id)
    expect(token).toMatch(/^bz2\./)
    expect(JSON.stringify((await get(`/orders/${id}`, buyer)).body)).not.toContain(token)
    expect(JSON.stringify((await get('/seller/orders', food.owner)).body)).not.toContain(token)
    expect((await get(`/orders/${id}/qr`)).status).toBe(401)
    for (const who of [other, food.owner]) expect((await get(`/orders/${id}/qr`, who)).status).toBe(404)

    const scan = (shop: Shop, value: string) => post('/seller/orders/scan', shop.owner, { token: value })
    expect((await scan(tech, token)).body.error.code).toBe('BAD_QR')
    expect((await scan(food, `bz2.${id}.1.${'a'.repeat(32)}`)).body.error.code).toBe('BAD_QR')
    expect((await post('/seller/orders/scan', buyer, { token })).status).toBe(403)

    const results = await Promise.all([scan(food, token), scan(food, token)])
    expect(results.map((r) => r.status).sort()).toEqual([200, 409])
    expect(await orderOf(id)).toMatchObject({ status: 'delivered', qrAvailable: false, canComplain: true })
    expect((await scan(food, token)).body.error.code).toBe('ALREADY_USED')
    expect((await get(`/orders/${id}/qr`, buyer)).status).toBe(409)
  })

  it('QR меняется каждую минуту, устаревший не принимается', async () => {
    const { id } = await paidOrder(food)
    await confirm(food, id)
    const scan = (value: string) => post('/seller/orders/scan', food.owner, { token: value })
    const minute = Math.ceil(Date.now() / 60_000) * 60_000
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(minute + 1000)
      const old = await qrOf(id)
      vi.setSystemTime(minute + 59_000)
      expect(await qrOf(id)).toBe(old)
      vi.setSystemTime(minute + 61_000)
      const fresh = await qrOf(id)
      expect(fresh).not.toBe(old)

      vi.setSystemTime(minute + 66_000)
      const refused = await scan(old)
      expect(refused.body.error.code).toBe('QR_EXPIRED')
      expect((await orderOf(id)).status).toBe('processing')
      // Номер минуты подписан: подменить его в старом QR нельзя.
      const forged = old.split('.')
      forged[2] = fresh.split('.')[2] as string
      expect((await scan(forged.join('.'))).body.error.code).toBe('BAD_QR')
      vi.setSystemTime(minute + 90_000)
      expect((await scan(fresh)).status).toBe(200)
    } finally {
      vi.useRealTimers()
    }
    const journal = await pool.query("SELECT actor_id, details FROM audit_log WHERE action = 'order.qr_scanned' ORDER BY id")
    expect(journal.rows.map((row) => [row.actor_id, row.details.result])).toEqual([
      [food.owner.id, 'expired'],
      [food.owner.id, 'delivered'],
    ])
  })

  it('скан на последней секунде минуты ещё проходит, позже 5 секунд — нет', async () => {
    const first = await paidOrder(food)
    await confirm(food, first.id)
    const second = await paidOrder(tech)
    await confirm(tech, second.id)
    const minute = Math.ceil(Date.now() / 60_000) * 60_000
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(minute + 59_000)
      const a = await qrOf(first.id)
      const b = await qrOf(second.id)
      vi.setSystemTime(minute + 64_000)
      expect((await post('/seller/orders/scan', food.owner, { token: a })).status).toBe(200)
      vi.setSystemTime(minute + 65_000)
      expect((await post('/seller/orders/scan', tech.owner, { token: b })).body.error.code).toBe('QR_EXPIRED')
    } finally {
      vi.useRealTimers()
    }
  })

  it('без QR доставку отмечает только администратор, с причиной и записью в журнал', async () => {
    const admin = await signIn('admin')
    const { id } = await paidOrder(food)
    const mark = (who: Person | undefined, body: object) => post(`/admin/orders/${id}/delivered`, who, body)
    expect((await mark(admin, { reason: 'рано' })).body.error.code).toBe('WRONG_STATE')
    await confirm(food, id)
    const qr = await qrOf(id)

    for (const who of [buyer, food.owner]) expect((await mark(who, { reason: 'я' })).status).toBe(403)
    expect((await mark(undefined, { reason: 'я' })).status).toBe(401)
    expect((await get('/admin/orders', food.owner)).status).toBe(403)
    expect((await mark(admin, { reason: '  ' })).status).toBe(422)

    const list = pageSchema(adminOrderSchema).parse((await get(`/admin/orders?id=${id}`, admin)).body.data).items
    expect(list.map((order) => order.id)).toEqual([id])
    expect(JSON.stringify(list)).not.toContain(qr)

    expect((await mark(admin, { reason: 'У курьера сломался телефон' })).status).toBe(204)
    expect((await mark(admin, { reason: 'ещё раз' })).status).toBe(409)
    expect((await orders(buyer))[0]).toMatchObject({ status: 'delivered', qrAvailable: false })
    expect((await post('/seller/orders/scan', food.owner, { token: qr })).body.error.code).toBe('ALREADY_USED')
    const journal = await pool.query("SELECT actor_id, entity_id, details FROM audit_log WHERE action = 'order.delivered_by_admin'")
    expect(journal.rows).toHaveLength(1)
    expect(journal.rows[0]).toMatchObject({ actor_id: admin.id, details: { reason: 'У курьера сломался телефон' } })
    expect(String(journal.rows[0].entity_id)).toBe(id)
  })

  it('администратор не отмечает заказ своего магазина', async () => {
    const { id } = await paidOrder(food)
    await confirm(food, id)
    await pool.query("INSERT INTO user_roles (user_id, role) VALUES ($1, 'admin')", [food.owner.id])
    // Права администратора действуют только после нового входа.
    food.owner.cookie = `sid=${await createSessions(redis).create(food.owner.id, { mfa: false })}`
    const refused = await post(`/admin/orders/${id}/delivered`, food.owner, { reason: 'сам' })
    expect(refused.body.error.code).toBe('OWN_SHOP')
  })
})

describe('я не получил и блокировка магазина', () => {
  const deliver = async () => {
    const { id } = await paidOrder(food)
    await confirm(food, id)
    await post('/seller/orders/scan', food.owner, { token: await qrOf(id) }).expect(200)
    return id
  }
  const complain = (id: string, who: Person) => post(`/orders/${id}/not-received`, who)

  it('жалоба только от покупателя, один раз и только после доставки; выплата заморожена', async () => {
    const admin = await signIn('admin')
    const { id } = await paidOrder(food)
    await confirm(food, id)
    expect((await complain(id, buyer)).status).toBe(409)
    await post('/seller/orders/scan', food.owner, { token: await qrOf(id) }).expect(200)
    expect((await complain(id, other)).status).toBe(404)
    expect((await complain(id, food.owner)).status).toBe(404)

    const results = await Promise.all([complain(id, buyer), complain(id, buyer)])
    expect(results.map((r) => r.status).sort()).toEqual([204, 409])
    expect(await orderOf(id)).toMatchObject({ disputed: true, canComplain: false })
    expect((await sellerOrders(food))[0]?.disputed).toBe(true)
    const told = await pool.query("SELECT user_id FROM notifications WHERE type = 'order.disputed'")
    expect(told.rows.map((row) => row.user_id)).toEqual([food.owner.id])

    for (const who of [buyer, food.owner]) expect((await get('/admin/complaints', who)).status).toBe(403)
    const list = pageSchema(complaintSchema).parse((await get('/admin/complaints', admin)).body.data).items
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ orderId: id, status: 'open', shopId: food.id, shopComplaints: 1, rejectedScans: 0 })
    expect(list[0]?.delivered?.byAdmin).toBe(false)
    const owner = await pool.query('SELECT phone FROM users WHERE id = $1', [food.owner.id])
    expect(list[0]?.delivered?.phone).toBe(owner.rows[0].phone)
  })

  it('через 3 дня после доставки пожаловаться нельзя', async () => {
    const id = await deliver()
    await endHold(id)
    expect((await complain(id, buyer)).status).toBe(409)
    expect((await orderOf(id)).canComplain).toBe(false)
  })

  it('после доставки покупателю сразу push с кнопкой «Я не получил», а без push — SMS', async () => {
    const id = await deliver()
    await createOrderServices(deps).dispatch()
    expect(sms.map((m) => m.text)).toContainEqual(expect.stringMatching(new RegExp(`Я не получил.*/orders/${id}$`)))
    await request(app)
      .put('/api/v1/me/push')
      .set('Origin', ORIGIN)
      .set('Cookie', buyer.cookie)
      .send({ endpoint: 'https://fcm.googleapis.com/fcm/send/buyer', keys: { p256dh: 'p', auth: 'a' } })
      .expect(204)
    sms.length = 0
    const second = await deliver()
    await createOrderServices(deps).dispatch()
    expect(pushed.find((p) => p.body.includes(`№${second} отмечен полученным`))?.action).toEqual({
      title: 'Я не получил',
      url: `/orders/${second}?dispute=1`,
    })
    expect(sms.filter((m) => m.text.includes('отмечен полученным'))).toEqual([])
  })

  it('блокирует только админ: товары скрыты, заказы не подтверждаются и не доставляются', async () => {
    const admin = await signIn('admin')
    const waiting = await paidOrder(food)
    await confirm(food, waiting.id)
    const token = await qrOf(waiting.id)
    const unconfirmed = await paidOrder(food)
    const block = (who: Person) => post(`/admin/shops/${food.id}/block`, who)
    for (const who of [buyer, food.owner]) expect((await block(who)).status).toBe(403)
    await block(admin).expect(204)

    expect((await post(`/cart/${food.product}`, other)).status).toBe(404)
    expect((await post(`/seller/orders/${unconfirmed.id}/confirm`, food.owner)).body.error.code).toBe('SHOP_BLOCKED')
    expect((await post('/seller/orders/scan', food.owner, { token })).body.error.code).toBe('SHOP_BLOCKED')
    expect((await orderOf(waiting.id)).status).toBe('processing')
    // Вернуть деньги покупателю заблокированный магазин всё же может.
    await post(`/seller/orders/${unconfirmed.id}/cancel`, food.owner, { reason: 'не сможем' }).expect(204)

    await request(app).delete(`/api/v1/admin/shops/${food.id}/block`).set('Origin', ORIGIN).set('Cookie', admin.cookie).expect(204)
    await addToCart(other, food.product)
    const journal = await pool.query("SELECT action FROM audit_log WHERE entity = 'shop' ORDER BY id")
    expect(journal.rows.map((row) => row.action)).toEqual(['shop.blocked', 'shop.unblocked'])
  })
})

describe('отмена и сроки', () => {
  it('покупатель отменяет только до подтверждения: возврат и остаток', async () => {
    const first = await paidOrder(tech)
    await post(`/orders/${first.id}/cancel`, buyer).expect(204)
    expect((await post(`/orders/${first.id}/cancel`, buyer)).status).toBe(409)
    expect(await stock(tech)).toBe(1)
    expect((await pool.query('SELECT amount, status FROM refunds')).rows).toEqual([{ amount: '115.00', status: 'done' }])
    const second = await paidOrder(tech)
    await confirm(tech, second.id)
    expect((await post(`/orders/${second.id}/cancel`, buyer)).status).toBe(409)
  })

  it('отмена одного магазина не трогает другой', async () => {
    await addToCart(buyer, food.product)
    await addToCart(buyer, tech.product)
    const id = (
      await checkout(
        buyer,
        [
          [food, 'pickup'],
          [tech, 'delivery'],
        ],
        125.1,
      ).expect(201)
    ).body.data.checkoutId as string
    await post(`/checkout/${id}/test-pay`, buyer).expect(200)
    const techOrder = (await sellerOrders(tech))[0]?.id ?? ''
    await post(`/seller/orders/${techOrder}/cancel`, tech.owner, { reason: 'Закончился' }).expect(204)
    expect((await orders(buyer)).map((o) => [o.shopName, o.status, o.refunded])).toEqual([
      ['Техника', 'refunded', true],
      ['Еда', 'paid', false],
    ])
    expect([await stock(food), await stock(tech)]).toEqual([4, 1])
  })

  it('24 часа на подтверждение и 3 дня на доставку, иначе отмена и возврат', async () => {
    const unconfirmed = await paidOrder(tech)
    const slow = await paidOrder(food)
    await confirm(food, slow.id)
    const { rows } = await pool.query(
      'SELECT extract(epoch FROM confirm_deadline - created_at)::int / 3600 AS hours, extract(epoch FROM deliver_deadline - now()) AS left FROM orders WHERE id = $1',
      [slow.id],
    )
    expect(rows[0].hours).toBe(24)
    expect(Math.round(Number(rows[0].left) / 86_400)).toBe(3)

    await createOrderServices(deps).orders.sweep()
    expect((await orders(buyer)).map((o) => o.status)).toEqual(['processing', 'paid'])
    await pool.query("UPDATE orders SET confirm_deadline = now() - interval '1 second', deliver_deadline = now() - interval '1 second'")
    expect((await post(`/seller/orders/${unconfirmed.id}/confirm`, tech.owner)).status).toBe(409)
    await createOrderServices(deps).orders.sweep()
    await createOrderServices(deps).orders.sweep()
    expect((await orders(buyer)).map((o) => o.status)).toEqual(['refunded', 'refunded'])
    expect([await stock(food), await stock(tech)]).toEqual([5, 1])
    expect((await pool.query('SELECT 1 FROM refunds')).rowCount).toBe(2)
  })
})

describe('уведомления', () => {
  const endpoint = (name: string) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys: { p256dh: 'p', auth: 'a' } })
  const subscribe = (who: Person, body: object) =>
    request(app).put('/api/v1/me/push').set('Origin', ORIGIN).set('Cookie', who.cookie).send(body)
  const dispatch = () => createOrderServices(deps).dispatch()

  it('без push о новом заказе и курьере приходит SMS, о подтверждении — нет', async () => {
    const { id } = await paidOrder(food)
    await dispatch()
    expect(sms.map((m) => m.text)).toEqual([expect.stringContaining(`Новый заказ №${id}`)])
    await confirm(food, id)
    await dispatch()
    expect(sms).toHaveLength(1)
    await post(`/seller/orders/${id}/arrived`, food.owner).expect(204)
    expect((await post(`/seller/orders/${id}/arrived`, food.owner)).status).toBe(409)
    await dispatch()
    await dispatch()
    expect(sms.map((m) => m.text)).toEqual([expect.any(String), expect.stringContaining('на месте')])
    const list = await get('/me/notifications', buyer)
    expect((list.body.data.items as { type: string }[]).map((n) => n.type)).toEqual(['order.arrived', 'order.confirmed'])
  })

  it('с push SMS не отправляется, мёртвая подписка удаляется', async () => {
    await subscribe(food.owner, endpoint('phone')).expect(204)
    await subscribe(food.owner, endpoint('gone')).expect(204)
    await paidOrder(food)
    await dispatch()
    expect(sms).toEqual([])
    expect(pushed.map((p) => p.endpoint)).toEqual(['https://fcm.googleapis.com/fcm/send/phone'])
    expect((await pool.query('SELECT 1 FROM push_subscriptions')).rowCount).toBe(1)
  })

  it('чужой адрес не принимается, чужую подписку не удалить, гостю закрыто', async () => {
    for (const url of ['https://localhost/x', 'http://fcm.googleapis.com/x', 'https://evil-fcm.googleapis.com.attacker.tj/x'])
      expect((await subscribe(buyer, { ...endpoint('a'), endpoint: url })).status, url).toBe(422)
    await subscribe(buyer, endpoint('mine')).expect(204)
    await request(app)
      .delete('/api/v1/me/push')
      .set('Origin', ORIGIN)
      .set('Cookie', other.cookie)
      .send({ endpoint: endpoint('mine').endpoint })
    expect((await pool.query('SELECT 1 FROM push_subscriptions')).rowCount).toBe(1)
    expect((await get('/me/push/key')).status).toBe(401)
    await post('/me/push/test', buyer).expect(204)
    expect((await post('/me/push/test', other)).status).toBe(502)
  })
})

describe('доставка магазина', () => {
  it('по умолчанию бесплатно, меняет только свой магазин', async () => {
    const save = (who: Person, body: object) =>
      request(app).put('/api/v1/seller/delivery').set('Origin', ORIGIN).set('Cookie', who.cookie).send(body)
    await save(food.owner, { selfDelivery: true, price: '', areas: '', pickup: false }).expect(204)
    expect((await get('/seller/delivery', food.owner)).body.data).toEqual({ selfDelivery: true, price: '', areas: '', pickup: false })
    await save(food.owner, { selfDelivery: true, price: '12,5', areas: 'Сино', pickup: true }).expect(204)
    await addToCart(buyer, food.product)
    const preview = checkoutPreviewSchema.parse((await get('/checkout/preview', buyer)).body.data)
    expect(preview.shops[0]?.options).toEqual([
      { type: 'delivery', price: 12.5, areas: 'Сино' },
      { type: 'pickup', price: 0, areas: '' },
    ])
    expect((await get('/seller/delivery', tech.owner)).body.data.price).toBe('15')
    expect((await save(food.owner, { selfDelivery: false, price: '', areas: '', pickup: false })).status).toBe(422)
    expect((await save(buyer, { selfDelivery: false, price: '', areas: '', pickup: true })).status).toBe(403)
  })
})

// Срок жалобы прошёл: деньги за заказ стали доступны продавцу.
async function endHold(id: string) {
  await pool.query("UPDATE ledger_entries SET available_at = now() - interval '1 minute' WHERE order_id = $1", [id])
}
async function received(shop: Shop = food) {
  const { id } = await paidOrder(shop)
  await confirm(shop, id)
  await post('/seller/orders/scan', shop.owner, { token: await qrOf(id) }).expect(200)
  return { id, itemId: (await orderOf(id)).items[0]?.id ?? '' }
}
const jpeg = () =>
  sharp({ create: { width: 20, height: 20, channels: 3, background: '#cc6600' } })
    .jpeg()
    .toBuffer()
// Самый маленький MP4 правильного строения: заголовок, кадры и описание с видеодорожкой.
const box = (type: string, ...parts: Buffer[]) => {
  const body = Buffer.concat(parts)
  const head = Buffer.alloc(8)
  head.writeUInt32BE(body.length + 8)
  head.write(type, 4, 'latin1')
  return Buffer.concat([head, body])
}
const movie = (handler: string) =>
  box('moov', box('trak', box('mdia', box('hdlr', Buffer.alloc(8), Buffer.from(handler), Buffer.alloc(12)))))
const start = box('ftyp', Buffer.from('mp42'), Buffer.alloc(8))
const video = Buffer.concat([start, box('mdat', Buffer.alloc(200, 1)), movie('vide')])
function send(path: string, who: Person, data: object, files: [field: 'photos' | 'video', body: Buffer, name: string][] = []) {
  const sent = request(app).post(`/api/v1${path}`).set('Origin', ORIGIN).set('Cookie', who.cookie).field('data', JSON.stringify(data))
  for (const [field, body, name] of files) sent.attach(field, body, name)
  return sent
}
const stored = async (folder: string) => (await readdir(join(uploadDir, folder)).catch(() => [])).length
const remove = (path: string, who: Person) => request(app).delete(`/api/v1${path}`).set('Origin', ORIGIN).set('Cookie', who.cookie)

describe('отзывы', () => {
  const review = (order: { id: string; itemId: string }, who: Person, rating = 5, files: Parameters<typeof send>[3] = []) =>
    send(`/orders/${order.id}/items/${order.itemId}/review`, who, { rating, body: 'Очень вкусно' }, files)
  const listed = async () => pageSchema(reviewSchema).parse((await get(`/products/${food.product}/reviews`)).body.data).items
  const rating = async () => productSchema.parse((await get(`/products/${food.product}`)).body.data).rating

  it('только покупатель, только после получения и один на товар в заказе', async () => {
    const paid = await paidOrder(food)
    const early = { id: paid.id, itemId: (await orderOf(paid.id)).items[0]?.id ?? '' }
    expect((await review(early, buyer)).status).toBe(409)
    await confirm(food, paid.id)
    await post('/seller/orders/scan', food.owner, { token: await qrOf(paid.id) }).expect(200)
    expect((await review(early, other)).status).toBe(404)
    expect((await review(early, food.owner)).status).toBe(404)
    expect((await review(early, buyer, 6)).status).toBe(422)
    expect((await review({ ...early, itemId: '999999' }, buyer)).status).toBe(404)
    expect((await request(app).post(`/api/v1/orders/${early.id}/items/${early.itemId}/review`).set('Origin', ORIGIN)).status).toBe(401)

    const results = await Promise.all([review(early, buyer), review(early, buyer)])
    expect(results.map((r) => r.status).sort()).toEqual([204, 409])
    expect(await listed()).toMatchObject([{ rating: 5, body: 'Очень вкусно', author: 'Тест' }])
    expect(await rating()).toEqual({ average: 5, count: 1 })
    expect((await orderOf(early.id)).items[0]?.review).toMatchObject({ rating: 5, hidden: false })
  })

  it('фото и видео проверяются по содержимому, отклонённые файлы не остаются', async () => {
    const order = await received()
    const before = await stored('media')
    expect((await review(order, buyer, 5, [['video', Buffer.from('это текст, а не видео'), 'a.mp4']])).body.error.code).toBe('BAD_VIDEO')
    expect((await review(order, buyer, 5, [['photos', Buffer.from('<svg/>'), 'a.jpg']])).body.error.code).toBe('BAD_IMAGE')
    const photo = await jpeg()
    const many = Array.from({ length: 6 }, (): [field: 'photos', body: Buffer, name: string] => ['photos', photo, 'a.jpg'])
    expect((await review(order, buyer, 5, many)).body.error.code).toBe('TOO_MANY_FILES')
    expect(
      (
        await review(order, buyer, 5, [
          ['video', video, 'a.mp4'],
          ['video', video, 'b.mp4'],
        ])
      ).body.error.code,
    ).toBe('TOO_MANY_FILES')
    expect(await stored('media')).toBe(before)
    expect((await orderOf(order.id)).items[0]?.review).toBeNull()

    await review(order, buyer, 4, [
      ['photos', photo, 'a.jpg'],
      ['video', video, 'любое имя.exe'],
    ]).expect(204)
    const files = (await listed())[0]?.files ?? []
    expect(files.map((f) => [f.kind, f.url.split('.').pop()])).toEqual([
      ['photo', 'webp'],
      ['video', 'mp4'],
    ])
    const clip = await request(app).get(files[1]?.url ?? '')
    expect(clip.status).toBe(200)
    expect(clip.headers['content-type']).toBe('video/mp4')
    // Общий адрес картинок вложения не отдаёт.
    expect((await get(`/uploads/media%2F${files[0]?.url.split('/').pop()}`)).status).toBe(404)
    await vi.waitFor(async () => expect(await stored('tmp')).toBe(0))
  })

  it('оборванная загрузка не роняет API и не оставляет файлов', async () => {
    const order = await received()
    const server = app.listen(0)
    try {
      const { port } = server.address() as AddressInfo
      const upload = httpRequest({
        port,
        method: 'POST',
        path: `/api/v1/orders/${order.id}/items/${order.itemId}/review`,
        headers: { Origin: ORIGIN, Cookie: buyer.cookie, 'Content-Type': 'multipart/form-data; boundary=x', 'Content-Length': 10_000_000 },
      })
      upload.on('error', () => undefined)
      upload.write('--x\r\nContent-Disposition: form-data; name="video"; filename="a.mp4"\r\nContent-Type: video/mp4\r\n\r\n')
      upload.write(Buffer.alloc(200_000, 1))
      await vi.waitFor(async () => expect(await stored('tmp')).toBe(1))
      upload.destroy()
      await vi.waitFor(async () => expect(await stored('tmp')).toBe(0))
      expect((await fetch(`http://localhost:${port}/api/v1/rules`)).status).toBe(200)
    } finally {
      server.close()
    }
  })

  it('администратор скрывает отзыв: его не видно и оценка не учитывается', async () => {
    const admin = await signIn('admin')
    const order = await received()
    await review(order, buyer, 1, [['photos', await jpeg(), 'a.jpg']]).expect(204)
    const url = (await listed())[0]?.files[0]?.url ?? ''
    const all = pageSchema(adminReviewSchema).parse((await get('/admin/reviews', admin)).body.data).items
    const id = all[0]?.id ?? ''
    for (const who of [buyer, food.owner]) {
      expect((await get('/admin/reviews', who)).status).toBe(403)
      expect((await post(`/admin/reviews/${id}/hide`, who)).status).toBe(403)
    }
    await post(`/admin/reviews/${id}/hide`, admin).expect(204)
    expect(await listed()).toEqual([])
    expect(await rating()).toEqual({ average: null, count: 0 })
    expect((await request(app).get(url)).status).toBe(404)
    for (const who of [other, food.owner]) expect((await request(app).get(url).set('Cookie', who.cookie)).status).toBe(404)
    for (const who of [buyer, admin]) expect((await request(app).get(url).set('Cookie', who.cookie)).status).toBe(200)
    await remove(`/admin/reviews/${id}/hide`, admin).expect(204)
    expect(await listed()).toHaveLength(1)
    const journal = await pool.query("SELECT action FROM audit_log WHERE entity = 'review' ORDER BY id")
    expect(journal.rows.map((row) => row.action)).toEqual(['review.hidden', 'review.shown'])
  })

  it('на неполученный заказ отзыва нет', async () => {
    const order = await received()
    await post(`/orders/${order.id}/not-received`, buyer).expect(204)
    expect((await orderOf(order.id)).canReview).toBe(false)
    expect((await review(order, buyer)).status).toBe(409)
  })
})

describe('жалобы на товар, возвраты и выплаты', () => {
  const complain = (order: { id: string; itemId: string }, who: Person, files: Parameters<typeof send>[3] = []) =>
    send(`/orders/${order.id}/complaint`, who, { itemId: order.itemId, reason: 'Товар пришёл испорченным' }, files)
  const proof = async (): Promise<Parameters<typeof send>[3]> => [['photos', await jpeg(), 'a.jpg']]
  const balance = async (shop: Shop) => balanceSchema.parse((await get('/seller/balance', shop.owner)).body.data)
  const complaints = async (admin: Person) => pageSchema(complaintSchema).parse((await get('/admin/complaints', admin)).body.data).items
  const decide = (id: string, who: Person, body: object) => post(`/admin/complaints/${id}/decide`, who, body)

  it('без фото или видео и после срока жалоба не принимается', async () => {
    const order = await received(tech)
    expect((await complain(order, buyer)).body.error.code).toBe('NO_PROOF')
    expect((await complain(order, other, await proof())).status).toBe(404)
    await endHold(order.id)
    expect((await complain(order, buyer, await proof())).body.error.message).toContain('Срок жалобы')
    expect(await balance(tech)).toMatchObject({ frozen: 0, available: 115 })
  })

  it('жалоба замораживает выплату, файлы видят только участники и администратор', async () => {
    const admin = await signIn('admin')
    const order = await received(tech)
    expect(await balance(tech)).toEqual({ waiting: 115, frozen: 0, available: 0, paid: 0, holdDays: 3 })
    await complain(order, buyer, await proof()).expect(204)
    expect((await complain(order, buyer, await proof())).status).toBe(409)
    expect(await balance(tech)).toMatchObject({ waiting: 0, frozen: 115, available: 0 })
    await endHold(order.id)
    expect(await balance(tech)).toMatchObject({ frozen: 115, available: 0 })

    const url = (await orderOf(order.id)).complaint?.files[0]?.url ?? ''
    expect((await sellerOrders(tech))[0]?.complaint?.files[0]?.url).toBe(url)
    expect((await request(app).get(url)).status).toBe(404)
    for (const who of [other, food.owner]) expect((await request(app).get(url).set('Cookie', who.cookie)).status).toBe(404)
    for (const who of [buyer, tech.owner, admin]) {
      const file = await request(app).get(url).set('Cookie', who.cookie)
      expect(file.status).toBe(200)
      expect(file.headers['cache-control']).toBe('private, no-cache')
    }
  })

  it('процент от цены товара вычитается из выплаты, решение принимается один раз', async () => {
    const admin = await signIn('admin')
    const order = await received(tech)
    await complain(order, buyer, await proof()).expect(204)
    const complaint = (await complaints(admin))[0]
    expect(complaint).toMatchObject({ kind: 'problem', base: 100, total: 115, item: 'Товар Техника' })
    const id = complaint?.id ?? ''
    for (const who of [buyer, tech.owner]) expect((await decide(id, who, { decision: 'full', note: 'я' })).status).toBe(403)
    for (const bad of [
      { decision: 'percent', note: 'без процента' },
      { decision: 'percent', percent: 101, note: 'много' },
      { decision: 'reject', note: ' ' },
    ])
      expect((await decide(id, admin, bad)).status).toBe(422)

    const results = await Promise.all([1, 2].map(() => decide(id, admin, { decision: 'percent', percent: 30, note: 'Часть испорчена' })))
    expect(results.map((r) => r.status).sort()).toEqual([204, 409])
    expect((await pool.query('SELECT amount, status FROM refunds')).rows).toEqual([{ amount: '30.00', status: 'done' }])
    expect(await balance(tech)).toMatchObject({ waiting: 85, frozen: 0 })
    expect((await orderOf(order.id)).complaint).toMatchObject({ status: 'resolved', refundAmount: 30, note: 'Часть испорчена' })
    const told = await pool.query("SELECT user_id, type FROM notifications WHERE type LIKE 'complaint.%' ORDER BY id")
    expect(told.rows).toEqual([
      { user_id: buyer.id, type: 'complaint.decided' },
      { user_id: tech.owner.id, type: 'complaint.closed' },
    ])
    const journal = await pool.query("SELECT details FROM audit_log WHERE action = 'complaint.decided'")
    expect(journal.rows[0].details).toMatchObject({ decision: 'percent', percent: 30, amount: 30 })
  })

  it('отказ размораживает, полный возврат обнуляет выплату', async () => {
    const admin = await signIn('admin')
    const first = await received(tech)
    await complain(first, buyer, await proof()).expect(204)
    await decide((await complaints(admin))[0]?.id ?? '', admin, { decision: 'reject', note: 'Товар целый' }).expect(204)
    expect((await pool.query('SELECT 1 FROM refunds')).rowCount).toBe(0)
    expect(await balance(tech)).toMatchObject({ waiting: 115, frozen: 0 })

    const second = await received(food)
    await post(`/orders/${second.id}/not-received`, buyer).expect(204)
    await decide((await complaints(admin))[0]?.id ?? '', admin, { decision: 'full', note: 'Курьер не был' }).expect(204)
    expect((await pool.query('SELECT amount FROM refunds')).rows).toEqual([{ amount: '10.10' }])
    expect(await balance(food)).toMatchObject({ waiting: 0, frozen: 0, available: 0 })
  })

  it('администратор не решает жалобу на свой магазин', async () => {
    const order = await received(tech)
    await complain(order, buyer, await proof()).expect(204)
    await pool.query("INSERT INTO user_roles (user_id, role) VALUES ($1, 'admin')", [tech.owner.id])
    // Права администратора действуют только после нового входа.
    tech.owner.cookie = `sid=${await createSessions(redis).create(tech.owner.id, { mfa: false })}`
    const id = (await complaints(tech.owner))[0]?.id ?? ''
    expect((await decide(id, tech.owner, { decision: 'reject', note: 'сам' })).body.error.code).toBe('OWN_SHOP')
  })

  it('выплата доступна после срока, отмечается один раз и только администратором', async () => {
    const admin = await signIn('admin')
    const order = await received(tech)
    const pay = (who: Person, amount: number) => post(`/admin/payouts/${tech.id}`, who, { amount })
    expect((await pay(admin, 115)).body.error.code).toBe('AMOUNT_CHANGED')
    await endHold(order.id)
    for (const who of [buyer, tech.owner]) {
      expect((await get('/admin/payouts', who)).status).toBe(403)
      expect((await pay(who, 115)).status).toBe(403)
    }
    expect((await get('/seller/balance', buyer)).status).toBe(403)
    const list = pageSchema(adminPayoutSchema).parse((await get('/admin/payouts', admin)).body.data).items
    expect(list).toMatchObject([{ shopId: tech.id, available: 115, paid: 0 }])
    expect((await pay(admin, 100)).status).toBe(409)
    const results = await Promise.all([pay(admin, 115), pay(admin, 115)])
    expect(results.map((r) => r.status).sort()).toEqual([204, 409])
    expect(await balance(tech)).toMatchObject({ available: 0, paid: 115 })
    expect((await pool.query('SELECT amount, status FROM payouts')).rows).toEqual([{ amount: '115.00', status: 'paid' }])
  })

  it('две наложившиеся отметки выплаты: деньги списываются один раз', async () => {
    const admin = await signIn('admin')
    await endHold((await received(tech)).id)
    const [late, early] = await overlap(pool, (db) => createMoneyService(db).pay(admin.id, tech.id, 115))
    expect(early.status).toBe('fulfilled')
    expect(late).toMatchObject({ status: 'rejected', reason: { code: 'AMOUNT_CHANGED' } })
    expect((await pool.query('SELECT amount FROM payouts')).rows).toEqual([{ amount: '115.00' }])
    expect(await balance(tech)).toMatchObject({ available: 0, paid: 115 })
  })

  it('выплата вычитается из баланса, каким бы ни было её время', async () => {
    const admin = await signIn('admin')
    await endHold((await received(tech)).id)
    await post(`/admin/payouts/${tech.id}`, admin, { amount: 115 }).expect(204)
    await pool.query("UPDATE ledger_entries SET available_at = now() + interval '1 day' WHERE type = 'payout'")
    expect(await balance(tech)).toMatchObject({ available: 0, waiting: 0, paid: 115 })
    expect((await post(`/admin/payouts/${tech.id}`, admin, { amount: 115 })).status).toBe(409)
  })

  it('срок меняет только администратор, правила показывают его всем', async () => {
    const admin = await signIn('admin')
    const put = (who: Person, body: object) =>
      request(app).put('/api/v1/admin/settings').set('Origin', ORIGIN).set('Cookie', who.cookie).send(body)
    expect((await get('/rules')).body.data).toEqual({ holdDays: 3 })
    expect((await put(buyer, { holdDays: 1 })).status).toBe(403)
    expect((await put(admin, { holdDays: 0 })).status).toBe(422)
    await put(admin, { holdDays: 10 }).expect(204)
    expect((await get('/rules')).body.data).toEqual({ holdDays: 10 })
    const order = await received(tech)
    const until = Date.parse((await orderOf(order.id)).complainUntil ?? '')
    expect(Math.round((until - Date.now()) / 86_400_000)).toBe(10)
    await pool.query("DELETE FROM settings WHERE key = 'hold_days'")
  })
})

describe('тип видео', () => {
  it('проверяется весь файл: за настоящим заголовком не спрятать страницу', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'bozor-video-'))
    const playable = async (body: Buffer, type: 'mp4' | 'webm' = 'mp4') => {
      const path = join(folder, 'clip')
      await writeFile(path, body)
      return isPlayableVideo(path, type)
    }
    const page = Buffer.from('<html><script>alert(1)</script></html>')
    expect(await playable(video)).toBe(true)
    // Телефон дописал что-то своё после готового фильма.
    expect(await playable(Buffer.concat([video, Buffer.from('SEFT-trailer')]))).toBe(true)
    expect(await playable(Buffer.concat([start, page]))).toBe(false)
    expect(await playable(Buffer.concat([start, box('mdat', page)]))).toBe(false)
    expect(await playable(Buffer.concat([start, box('mdat', page), movie('soun')]))).toBe(false)
    expect(await playable(video.subarray(0, video.length - 10))).toBe(false)

    // WebM: EBML, сегмент без размера, дорожки и кадры.
    const ebml = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x84, 0x77, 0x65, 0x62, 0x6d])
    const segment = Buffer.from([0x18, 0x53, 0x80, 0x67, 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff])
    const tracks = Buffer.from([0x16, 0x54, 0xae, 0x6b, 0x81, 0x00])
    const cluster = Buffer.from([0x1f, 0x43, 0xb6, 0x75, 0x81, 0x00])
    expect(await playable(Buffer.concat([ebml, segment, tracks, cluster]), 'webm')).toBe(true)
    expect(await playable(Buffer.concat([ebml, page]), 'webm')).toBe(false)
    await rm(folder, { recursive: true, force: true })
  })

  it('узнаётся по первым байтам', () => {
    const ftyp = (brand: string) => Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from(`ftyp${brand}`), Buffer.alloc(8)])
    expect(videoType(ftyp('isom'))).toBe('mp4')
    expect(videoType(ftyp('qt  '))).toBe('mov')
    expect(videoType(ftyp('heic'))).toBeNull()
    expect(videoType(Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.from('....webm')]))).toBe('webm')
    expect(videoType(Buffer.from('<html>'))).toBeNull()
  })
})

const messagesOf = async (chat: string, who: Person) =>
  pageSchema(messageSchema).parse((await get(`/conversations/${chat}/messages`, who).expect(200)).body.data).items
const chatsOf = async (who: Person, side: 'mine' | 'seller' = 'mine') =>
  pageSchema(conversationSchema).parse((await get(`/conversations?as=${side}`, who).expect(200)).body.data).items
const unreadOf = async (who: Person) => unreadSchema.parse((await get('/conversations/unread', who).expect(200)).body.data)
const say = (chat: string, who: Person, body: string, files: Parameters<typeof send>[3] = [], key: string = randomUUID()) =>
  send(`/conversations/${chat}/messages`, who, { key, body }, files)
const openChat = async (orderId: string, who: Person) =>
  createdSchema.parse((await post('/conversations', who, { orderId }).expect(200)).body.data).id
const noticesOf = async (who: Person, type: string) =>
  (await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND type = $2', [who.id, type])).rows[0]
    ?.n

describe('чат с магазином', () => {
  it('открывается только по оплаченному заказу и только его сторонами', async () => {
    await addToCart(other, food.product)
    await checkout(other, [[food, 'delivery']], 10.1).expect(201)
    const unpaid = (await orders(other))[0]?.id ?? ''
    expect((await post('/conversations', other, { orderId: unpaid })).status).toBe(404)
    expect((await post('/conversations', food.owner, { orderId: unpaid })).status).toBe(404)

    const { id } = await paidOrder(tech)
    expect((await post('/conversations', other, { orderId: id })).status).toBe(404)
    expect((await post('/conversations', food.owner, { orderId: id })).status).toBe(404)
    expect((await post('/conversations', undefined, { orderId: id })).status).toBe(401)
    const chat = await openChat(id, buyer)
    expect(await openChat(id, tech.owner)).toBe(chat)
    expect(await openChat(id, buyer)).toBe(chat)
    // Пустой чат в списке не показывается.
    expect(await chatsOf(buyer)).toEqual([])
  })

  it('переписка, непрочитанные и одно уведомление на пачку сообщений', async () => {
    const { id } = await paidOrder(food)
    const chat = await openChat(id, buyer)
    await say(chat, buyer, 'Здравствуйте').expect(204)
    await say(chat, buyer, 'Без лука, пожалуйста').expect(204)
    expect(await noticesOf(food.owner, 'message.new')).toBe(1)
    expect((await unreadOf(food.owner)).seller).toBe(2)
    expect((await unreadOf(buyer)).buyer).toBe(0)
    expect(await chatsOf(food.owner, 'seller')).toMatchObject([
      { id: chat, role: 'seller', title: 'Тест', orderId: id, lastText: 'Без лука, пожалуйста', unread: 2, person: null },
    ])

    await post(`/conversations/${chat}/read`, food.owner).expect(204)
    expect((await unreadOf(food.owner)).seller).toBe(0)
    await say(chat, food.owner, 'Хорошо').expect(204)
    expect(await noticesOf(buyer, 'message.new')).toBe(1)
    expect((await unreadOf(buyer)).buyer).toBe(1)
    expect(await chatsOf(buyer)).toMatchObject([{ role: 'buyer', title: 'Еда', unread: 1 }])
    expect((await messagesOf(chat, buyer)).map((m) => [m.body, m.mine, m.author])).toEqual([
      ['Хорошо', false, 'Еда'],
      ['Без лука, пожалуйста', true, 'Тест'],
      ['Здравствуйте', true, 'Тест'],
    ])
    const note = await get('/me/notifications', buyer)
    expect(JSON.stringify(note.body)).toContain(chat)
    expect(notificationMessage('message.new', { shopName: 'Еда', orderId: id, conversationId: chat }).url).toBe(`/chats/${chat}`)
  })

  it('продавец видит покупателя и в общих «Чатах»: цифра в меню совпадает со списком', async () => {
    const { id } = await paidOrder(food)
    const chat = await openChat(id, buyer)
    await say(chat, buyer, 'Есть сегодня?').expect(204)

    const listed = await chatsOf(food.owner)
    expect(listed).toMatchObject([{ id: chat, role: 'seller', title: 'Тест', lastText: 'Есть сегодня?', unread: 1 }])
    const counted = await unreadOf(food.owner)
    expect(counted.buyer + counted.seller).toBe(listed.reduce((sum, item) => sum + item.unread, 0))
    // Чужому переписка не попадает ни в один список.
    expect(await chatsOf(other)).toEqual([])
    expect(await chatsOf(tech.owner)).toEqual([])
    expect(await chatsOf(tech.owner, 'seller')).toEqual([])
  })

  it('чужой не читает и не пишет; администратор только читает', async () => {
    const { id } = await paidOrder(food)
    const chat = await openChat(id, buyer)
    await say(chat, buyer, 'Секрет').expect(204)
    for (const who of [other, tech.owner]) {
      expect((await get(`/conversations/${chat}`, who)).status).toBe(404)
      expect((await get(`/conversations/${chat}/messages`, who)).status).toBe(404)
      expect((await say(chat, who, 'влезаю')).status).toBe(404)
      expect((await post(`/conversations/${chat}/read`, who)).status).toBe(404)
    }
    expect((await get(`/conversations/${chat}/messages`)).status).toBe(401)
    const admin = await signIn('admin')
    expect((await messagesOf(chat, admin)).map((m) => m.body)).toEqual(['Секрет'])
    expect((await say(chat, admin, 'ответ')).status).toBe(403)
    await post(`/conversations/${chat}/read`, admin).expect(204)
    expect((await unreadOf(food.owner)).seller).toBe(1)
  })

  it('пустое и повторное сообщение', async () => {
    const { id } = await paidOrder(food)
    const chat = await openChat(id, buyer)
    expect((await say(chat, buyer, '   ')).body.error.code).toBe('EMPTY')
    expect((await say(chat, buyer, 'я'.repeat(2001))).status).toBe(422)
    const key = randomUUID()
    const twice = await Promise.all([say(chat, buyer, 'Раз', [], key), say(chat, buyer, 'Раз', [], key)])
    expect(twice.map((r) => r.status)).toEqual([204, 204])
    await say(chat, buyer, 'Раз', [['photos', await jpeg(), 'a.jpg']], key).expect(204)
    expect(await messagesOf(chat, buyer)).toHaveLength(1)
    expect((await pool.query('SELECT 1 FROM attachments WHERE message_id IS NOT NULL')).rowCount).toBe(0)
  })

  it('фото и видео видят только участники и администратор', async () => {
    const { id } = await paidOrder(food)
    const chat = await openChat(id, buyer)
    const before = await stored('media')
    expect((await say(chat, buyer, '', [['video', Buffer.from('не видео'), 'a.mp4']])).body.error.code).toBe('BAD_VIDEO')
    expect(await stored('media')).toBe(before)
    await say(chat, buyer, '', [
      ['photos', await jpeg(), 'a.jpg'],
      ['video', video, 'a.mp4'],
    ]).expect(204)
    const files = (await messagesOf(chat, food.owner))[0]?.files ?? []
    expect(files.map((f) => f.kind)).toEqual(['photo', 'video'])
    expect(await chatsOf(buyer)).toMatchObject([{ lastText: 'Фото или видео' }])
    const admin = await signIn('admin')
    for (const file of files) {
      for (const who of [buyer, food.owner, admin]) await request(app).get(file.url).set('Cookie', who.cookie).expect(200)
      for (const who of [other, tech.owner]) await request(app).get(file.url).set('Cookie', who.cookie).expect(404)
      await request(app).get(file.url).expect(404)
    }
  })

  it('не больше 30 сообщений в минуту', async () => {
    const { id } = await paidOrder(food)
    const chat = await openChat(id, buyer)
    for (let i = 0; i < 30; i++) await say(chat, buyer, `${i}`).expect(204)
    expect((await say(chat, buyer, 'лишнее')).status).toBe(429)
    const first = pageSchema(messageSchema).parse((await get(`/conversations/${chat}/messages`, buyer)).body.data)
    expect(first.items).toHaveLength(30)
    expect(first.nextCursor).toBeNull()
  })

  it('администратор видит ссылку на переписку в жалобе', async () => {
    const order = await received()
    const chat = await openChat(order.id, buyer)
    await post(`/orders/${order.id}/not-received`, buyer).expect(204)
    const admin = await signIn('admin')
    const complaints = async () => pageSchema(complaintSchema).parse((await get('/admin/complaints', admin)).body.data).items
    expect((await complaints())[0]?.conversationId).toBeNull()
    await say(chat, buyer, 'Где заказ?').expect(204)
    expect((await complaints())[0]?.conversationId).toBe(chat)
  })
})

describe('поддержка', () => {
  const ticket = (
    who: Person,
    data: { topic?: string; orderId?: string | null; body?: string; key?: string } = {},
    files: Parameters<typeof send>[3] = [],
  ) =>
    send(
      '/conversations/support',
      who,
      { key: randomUUID(), topic: 'payment', orderId: null, body: 'Деньги списались дважды', ...data },
      files,
    )
  const created = async (who: Person, data: Parameters<typeof ticket>[1] = {}) =>
    createdSchema.parse((await ticket(who, data).expect(201)).body.data).id
  const staffList = async (admin: Person, query = '') =>
    pageSchema(conversationSchema).parse((await get(`/admin/support${query}`, admin).expect(200)).body.data).items

  it('обращение видят автор и администратор, статусы меняются', async () => {
    const admin = await signIn('admin')
    const chat = await created(buyer)
    expect(await noticesOf(admin, 'support.new')).toBe(1)
    expect((await unreadOf(admin)).staff).toBe(1)
    expect(await staffList(admin)).toMatchObject([
      { id: chat, status: 'new', topic: 'payment', unread: 1, role: 'staff', person: { name: 'Тест' } },
    ])
    for (const who of [other, food.owner]) {
      expect((await get(`/conversations/${chat}/messages`, who)).status).toBe(404)
      expect((await say(chat, who, 'влезаю')).status).toBe(404)
      expect((await get('/admin/support', who)).status).toBe(403)
      expect((await post(`/admin/support/${chat}/status`, who, { status: 'closed' })).status).toBe(403)
    }
    expect((await get('/admin/support')).status).toBe(401)
    expect((await ticket(buyer, {}).set('Cookie', '')).status).toBe(401)

    await say(chat, admin, 'Проверим').expect(204)
    expect(await noticesOf(buyer, 'support.reply')).toBe(1)
    expect((await unreadOf(admin)).staff).toBe(0)
    expect((await messagesOf(chat, buyer))[0]).toMatchObject({ mine: false, author: 'Поддержка' })
    expect((await messagesOf(chat, admin))[0]?.mine).toBe(true)
    expect(await chatsOf(buyer)).toMatchObject([{ role: 'author', status: 'in_progress', title: 'Поддержка · Оплата', unread: 1 }])

    await post(`/admin/support/${chat}/status`, admin, { status: 'closed' }).expect(204)
    expect(await staffList(admin, '?status=new')).toEqual([])
    expect((await staffList(admin, '?status=closed')).map((c) => c.id)).toEqual([chat])
    await say(chat, buyer, 'Ещё вопрос').expect(204)
    expect((await chatsOf(buyer))[0]?.status).toBe('new')
    const audit = await pool.query("SELECT 1 FROM audit_log WHERE action = 'ticket.status'")
    expect(audit.rowCount).toBe(1)
  })

  it('заказ к обращению — только свой', async () => {
    const { id } = await paidOrder(food)
    const listed = async (who: Person) => ticketOrderSchema.array().parse((await get('/conversations/orders', who)).body.data)
    expect(await listed(buyer)).toMatchObject([{ id, side: 'purchase', shopName: 'Еда' }])
    expect(await listed(food.owner)).toMatchObject([{ id, side: 'sale' }])
    expect(await listed(other)).toEqual([])
    expect((await ticket(other, { orderId: id })).status).toBe(404)
    expect((await ticket(tech.owner, { orderId: id })).status).toBe(404)
    await ticket(food.owner, { orderId: id, topic: 'delivery' }).expect(201)
    await ticket(buyer, { orderId: id, topic: 'order' }).expect(201)
    expect((await ticket(buyer, { topic: 'жалоба' })).status).toBe(422)
    expect((await ticket(buyer, { body: ' ' })).status).toBe(422)
  })

  it('повторная отправка не создаёт второе обращение, файлы закрыты', async () => {
    const key = randomUUID()
    const photo = await jpeg()
    const results = await Promise.all([
      ticket(buyer, { key }, [['photos', photo, 'a.jpg']]),
      ticket(buyer, { key }, [['photos', photo, 'a.jpg']]),
    ])
    expect(results.map((r) => r.status)).toEqual([201, 201])
    const ids = results.map((r) => createdSchema.parse(r.body.data).id)
    expect(ids[0]).toBe(ids[1])
    expect((await pool.query("SELECT 1 FROM conversations WHERE type = 'support'")).rowCount).toBe(1)
    expect((await pool.query('SELECT 1 FROM attachments')).rowCount).toBe(1)
    const file = (await messagesOf(ids[0] ?? '', buyer))[0]?.files[0]?.url ?? ''
    await request(app).get(file).set('Cookie', buyer.cookie).expect(200)
    await request(app).get(file).set('Cookie', other.cookie).expect(404)
  })
})

describe('мгновенные сообщения', () => {
  it('событие получают только участники; гость и чужой сайт не подключаются', async () => {
    // Настройки Redis как на сервере: команды без соединения сразу отклоняются.
    const url = new URL(process.env.REDIS_URL ?? 'redis://localhost:6379')
    url.pathname = '/10'
    const fresh = createRedis(url.toString(), deps.logger)
    const realtime = createRealtime({ pool, redis: fresh, corsOrigin: ORIGIN, production: false, logger: deps.logger })
    const live = createApp({ ...deps, realtime })
    const server = live.listen(0)
    // Сразу после старта соединения с Redis ещё нет: сервер не должен падать.
    realtime.attach(server)
    await vi.waitFor(() => expect(fresh.status).toBe('ready'))
    const address = `http://localhost:${(server.address() as AddressInfo).port}`
    const sockets: Socket[] = []
    const open = (cookie: string, origin = ORIGIN) =>
      new Promise<{ socket: Socket; events: unknown[] }>((resolve, reject) => {
        const socket = connect(address, {
          path: SOCKET_PATH,
          addTrailingSlash: false,
          transports: ['websocket'],
          reconnection: false,
          extraHeaders: { cookie, origin },
        })
        sockets.push(socket)
        const events: unknown[] = []
        socket.on('chat', (event: unknown) => events.push(event))
        socket.on('connect', () => resolve({ socket, events }))
        socket.on('connect_error', reject)
      })
    try {
      await expect(open('')).rejects.toThrow()
      await expect(open('sid=podelka')).rejects.toThrow()
      await expect(open(buyer.cookie, 'https://evil.example')).rejects.toThrow()

      const { id } = await paidOrder(food)
      const chat = await openChat(id, buyer)
      const admin = await signIn('admin')
      const [shop, mine, stranger, staff] = await Promise.all([food.owner, buyer, other, admin].map((who) => open(who.cookie)))
      const sent = await request(server)
        .post(`/api/v1/conversations/${chat}/messages`)
        .set('Origin', ORIGIN)
        .set('Cookie', buyer.cookie)
        .field('data', JSON.stringify({ key: randomUUID(), body: 'Здравствуйте' }))
      expect(sent.status).toBe(204)
      await vi.waitFor(() => expect(shop?.events).toEqual([{ conversationId: chat }]))
      await vi.waitFor(() => expect(mine?.events).toEqual([{ conversationId: chat }]))
      expect(stranger?.events).toEqual([])
      expect(staff?.events).toEqual([])

      // Переподключение чата не считается действием администратора.
      const session = `session:${sessionId(admin.cookie.slice('sid='.length))}`
      await redis.expire(session, 100)
      await open(admin.cookie)
      expect(await redis.ttl(session)).toBeLessThanOrEqual(100)

      // После выхода живой чат этой сессии отключается, остальные работают.
      await request(server).post('/api/v1/auth/logout').set('Origin', ORIGIN).set('Cookie', buyer.cookie).expect(204)
      await vi.waitFor(() => expect(mine?.socket.connected).toBe(false))
      expect(shop?.socket.connected).toBe(true)
    } finally {
      for (const socket of sockets) socket.disconnect()
      realtime.close()
      fresh.disconnect()
      await new Promise((resolve) => server.close(resolve))
    }
  })
})

describe('удержание товара без оплаты', () => {
  const stockOf = async (shop: Shop, qty: number) => pool.query('UPDATE products SET stock = $2 WHERE id = $1', [shop.product, qty])
  const inCart = async (who: Person, shop: Shop, qty: number) => {
    await pool.query(
      'INSERT INTO cart_items (user_id, product_id, qty) VALUES ($1, $2, $3) ON CONFLICT (user_id, product_id) DO UPDATE SET qty = $3',
      [who.id, shop.product, qty],
    )
  }
  const buy = (who: Person, qty: number) => checkout(who, [[food, 'pickup']], Math.round(1010 * qty) / 100)
  const from = (who: Person, address: string, qty: number) =>
    post('/checkout', who, {
      key: randomUUID(),
      choices: [{ shopId: food.id, type: 'pickup' }],
      contact,
      expectedTotal: Math.round(1010 * qty) / 100,
    }).set('X-Forwarded-For', address)
  // Прошлые оформления одного покупателя: оплаченные или брошенные.
  const past = (who: Person, status: 'paid' | 'expired', count: number, age: string) =>
    pool.query(
      `INSERT INTO checkouts (user_id, total, idempotency_key, status, expires_at, created_at)
       SELECT $1, 1, gen_random_uuid(), $2, now(), now() - $4::interval FROM generate_series(1, $3)`,
      [who.id, status, count, age],
    )

  it('новый покупатель держит не больше половины остатка и 10 штук, прежний резерв при отказе цел', async () => {
    await stockOf(food, 12)
    await inCart(buyer, food, 2)
    await buy(buyer, 2).expect(201)
    await inCart(buyer, food, 7)
    const refused = await buy(buyer, 7).expect(422)
    expect(refused.body.error.code).toBe('HOLD_LIMIT')
    expect(await stock(food)).toBe(10)
    await stockOf(food, 100)
    await inCart(buyer, food, 11)
    await buy(buyer, 11).expect(422)
    await inCart(buyer, food, 10)
    await buy(buyer, 10).expect(201)
  })

  it('тот, кто уже платил, берёт и весь остаток', async () => {
    await past(buyer, 'paid', 1, '40 days')
    await stockOf(food, 25)
    await inCart(buyer, food, 25)
    await buy(buyer, 25).expect(201)
    expect(await stock(food)).toBe(0)
  })

  it('кто часто не платит, оформляет один раз в сутки', async () => {
    await past(buyer, 'expired', 10, '2 days')
    await inCart(buyer, food, 1)
    await buy(buyer, 1).expect(201)
    const refused = await buy(buyer, 1).expect(429)
    expect(refused.body.error.message).toContain('одно оформление в сутки')
  })

  it('несколько новых аккаунтов с одного адреса не держат весь остаток', async () => {
    await stockOf(food, 20)
    const people = [buyer, other, await signIn(), await signIn()]
    for (const person of people) await inCart(person, food, 7)
    await from(people[0] as Person, '203.0.113.9', 7).expect(201)
    await from(people[1] as Person, '203.0.113.9', 7).expect(201)
    // Осталось 6, чужих с этого адреса держится 14 из 20: это и есть предел в 70%.
    await inCart(people[2] as Person, food, 3)
    await from(people[2] as Person, '203.0.113.9', 3).expect(429)
    expect(await stock(food)).toBe(6)
    // Покупатель с другого адреса не пострадал.
    await from(people[2] as Person, '203.0.113.10', 3).expect(201)
  })

  it('с одного адреса не больше 30 неоплаченных за сутки, тому, кто платил, это не мешает', async () => {
    await past(other, 'expired', 30, '1 hour')
    await pool.query("UPDATE checkouts SET ip = '203.0.113.11'")
    await inCart(buyer, food, 1)
    await from(buyer, '203.0.113.11', 1).expect(429)
    await past(buyer, 'paid', 1, '40 days')
    await from(buyer, '203.0.113.11', 1).expect(201)
  })
})

describe('диск и файлы', () => {
  const ticket = (who: Person, files: Parameters<typeof send>[3] = [], via = app) => {
    const sent = request(via)
      .post('/api/v1/conversations/support')
      .set('Origin', ORIGIN)
      .set('Cookie', who.cookie)
      .field('data', JSON.stringify({ topic: 'other', orderId: null, body: 'Помогите', key: randomUUID() }))
    for (const [field, body, name] of files) sent.attach(field, body, name)
    return sent
  }
  // Крупнее, чем обычная текстовая форма: такой запрос проверяется на место и суточные лимиты.
  const bigVideo = Buffer.concat([start, box('mdat', Buffer.alloc(200_000, 1)), movie('vide')])

  it('на заполненном диске файлы не принимаются, текст проходит, админ получает предупреждение', async () => {
    const admin = await signIn('admin')
    const full = createApp({ ...deps, freeBytes: async () => 100 * 1024 * 1024, uploadMinFreeMb: 2048 })
    const refused = await ticket(buyer, [['video', bigVideo, 'v.mp4']], full)
    expect(refused.status).toBe(507)
    expect(refused.body.error.code).toBe('DISK_FULL')
    await ticket(buyer, [], full).expect(201)
    await ticket(buyer, [['video', bigVideo, 'v.mp4']], full).expect(507)
    const told = await pool.query("SELECT user_id FROM notifications WHERE type = 'admin.alert'")
    expect(told.rows).toEqual([{ user_id: admin.id }])
  })

  it('доказательства по жалобе принимаются, пока есть хотя бы четверть запаса', async () => {
    const order = await paidOrder(food)
    await confirm(food, order.id)
    await post('/seller/orders/scan', food.owner, { token: await qrOf(order.id) }).expect(200)
    const itemId = (await orderOf(order.id)).items[0]?.id ?? ''
    const low = createApp({ ...deps, freeBytes: async () => 900 * 1024 * 1024, uploadMinFreeMb: 2048 })
    await ticket(buyer, [['video', bigVideo, 'v.mp4']], low).expect(507)
    const complaint = request(low)
      .post(`/api/v1/orders/${order.id}/complaint`)
      .set('Origin', ORIGIN)
      .set('Cookie', buyer.cookie)
      .field('data', JSON.stringify({ itemId, reason: 'Товар пришёл испорченным' }))
      .attach('video', bigVideo, 'v.mp4')
    expect((await complaint).status).toBe(204)
  })

  it('у каждого свой предел вложений за сутки и по объёму', async () => {
    const photo = await jpeg()
    await ticket(buyer, [['photos', photo, 'a.jpg']]).expect(201)
    const saved = await pool.query('SELECT uploaded_by, size FROM attachments')
    expect(saved.rows[0]?.uploaded_by).toBe(buyer.id)
    expect(Number(saved.rows[0]?.size)).toBeGreaterThan(0)

    await pool.query(
      `INSERT INTO attachments (message_id, file, kind, uploaded_by)
       SELECT (SELECT max(id) FROM messages), gen_random_uuid() || '.webp', 'photo', $1 FROM generate_series(1, 49)`,
      [buyer.id],
    )
    const before = await stored('media')
    const refused = await ticket(buyer, [['photos', photo, 'a.jpg']]).expect(429)
    expect(refused.body.error.code).toBe('FILE_LIMIT')
    expect(await stored('media')).toBe(before)
    await ticket(buyer).expect(201)
    await ticket(other, [['photos', photo, 'a.jpg']]).expect(201)

    await pool.query("UPDATE attachments SET created_at = now() - interval '2 days', size = 30000000 WHERE uploaded_by = $1", [buyer.id])
    await ticket(buyer, [['photos', photo, 'a.jpg']]).expect(429)
  })

  it('брошенные файлы уходят в корзину и удаляются, вложения и свежие файлы остаются', async () => {
    await ticket(buyer, [['photos', await jpeg(), 'a.jpg']]).expect(201)
    const kept = (await pool.query<{ file: string }>('SELECT file FROM attachments')).rows[0]?.file ?? ''
    const [orphan, fresh] = [`${randomUUID()}.webp`, `${randomUUID()}.mp4`]
    const age = (path: string, hours: number) => {
      const then = new Date(Date.now() - hours * 3_600_000)
      return utimes(join(uploadDir, path), then, then)
    }
    for (const file of [orphan, fresh]) await writeFile(join(uploadDir, 'media', file), 'x')
    await writeFile(join(uploadDir, 'media', 'readme.txt'), 'не наш файл')
    for (const file of [kept, orphan, 'readme.txt']) await age(join('media', file), 72)

    const alerts = createAlerts({ pool, redis, logger: deps.logger })
    const cleanup = createUploadCleanup({ pool, uploadDir, alerts, logger: deps.logger })
    await cleanup()
    const left = await readdir(join(uploadDir, 'media'))
    expect(left).toContain(kept)
    expect(left).toContain(fresh)
    expect(left).toContain('readme.txt')
    expect(left).not.toContain(orphan)
    expect(await readdir(join(uploadDir, 'trash', 'media'))).toContain(orphan)

    await age(join('trash', 'media', orphan), 8 * 24)
    await cleanup()
    expect(await readdir(join(uploadDir, 'trash', 'media'))).not.toContain(orphan)
    expect(await readdir(join(uploadDir, 'media'))).toContain(kept)
  })

  it('если без записей оказалась большая часть файлов, уборка ничего не трогает', async () => {
    await signIn('admin')
    const old = new Date(Date.now() - 72 * 3_600_000)
    await mkdir(join(uploadDir, 'media'), { recursive: true })
    for (let i = 0; i < 100; i++) {
      const file = join(uploadDir, 'media', `${randomUUID()}.webp`)
      await writeFile(file, 'x')
      await utimes(file, old, old)
    }
    const before = await stored('media')
    const alerts = createAlerts({ pool, redis, logger: deps.logger })
    await createUploadCleanup({ pool, uploadDir, alerts, logger: deps.logger })()
    expect(await stored('media')).toBe(before)
    expect((await pool.query("SELECT 1 FROM notifications WHERE type = 'admin.alert'")).rowCount).toBe(1)
  })
})
