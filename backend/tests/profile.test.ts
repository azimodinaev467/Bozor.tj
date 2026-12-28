import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { userSchema } from '@bozor/shared'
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

const ORIGIN = 'http://localhost:3000'
let pool: pg.Pool
let redis: Redis
let app: ReturnType<typeof createApp>
let uploadDir: string
let photo: Buffer

beforeAll(async () => {
  const database = await createTestDatabase('bozor_test_profile')
  database.migrate('up')
  const logger = pino({ level: 'silent' })
  pool = createPool(database.url, logger)
  const redisUrl = new URL(process.env.REDIS_URL ?? 'redis://localhost:6379')
  redisUrl.pathname = '/11'
  redis = new Redis(redisUrl.toString())
  uploadDir = await mkdtemp(join(tmpdir(), 'bozor-avatars-'))
  photo = await sharp({ create: { width: 900, height: 600, channels: 3, background: '#c48b58' } })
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
    sms: { send: async () => ({ msgId: null }) },
  })
})
afterAll(async () => {
  await redis?.quit()
  await pool?.end()
  if (uploadDir) await rm(uploadDir, { recursive: true, force: true })
})
beforeEach(async () => {
  for (const file of await readdir(uploadDir)) await rm(join(uploadDir, file))
  await redis.flushdb()
  await pool.query('TRUNCATE users RESTART IDENTITY CASCADE')
})

async function signIn(phone: string): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    "INSERT INTO users (name, phone, password_hash) VALUES ('Мадина', $1, 'x') RETURNING id",
    [phone],
  )
  return `sid=${await createSessions(redis).create(rows[0]?.id ?? '')}`
}
const upload = (cookie: string, file: Buffer = photo) =>
  request(app).put('/api/v1/me/avatar').set('Origin', ORIGIN).set('Cookie', cookie).attach('avatar', file, 'a.jpg')
const me = async (cookie: string) => userSchema.parse((await request(app).get('/api/v1/auth/me').set('Cookie', cookie)).body.data)

describe('фото профиля', () => {
  it('без входа и с чужого сайта не принимается', async () => {
    const guest = await request(app).put('/api/v1/me/avatar').set('Origin', ORIGIN).attach('avatar', photo, 'a.jpg')
    expect(guest.status).toBe(401)
    const cookie = await signIn('992900000001')
    expect((await upload(cookie).set('Origin', 'https://zlo.example')).status).toBe(403)
    expect(await readdir(uploadDir)).toEqual([])
  })

  it('сохраняется уменьшенным, заменяет прежнее и не трогает чужое', async () => {
    const first = await signIn('992900000001')
    const other = await signIn('992900000002')
    expect((await me(first)).avatar).toBeNull()
    await upload(first).expect(200)
    const before = (await me(first)).avatar ?? ''
    const image = await request(app).get(before)
    expect(image.headers['content-type']).toBe('image/webp')
    expect((await sharp(image.body as Buffer).metadata()).width).toBe(256)

    const replaced = userSchema.parse((await upload(first).expect(200)).body.data)
    expect(replaced.avatar).not.toBe(before)
    expect((await me(first)).avatar).toBe(replaced.avatar)
    expect(await readdir(uploadDir)).toHaveLength(1)
    expect((await me(other)).avatar).toBeNull()
  })

  it('не картинка и пустой запрос отклоняются, лишних файлов нет', async () => {
    const cookie = await signIn('992900000001')
    expect((await upload(cookie, Buffer.from('<svg/>'))).status).toBe(422)
    expect((await request(app).put('/api/v1/me/avatar').set('Origin', ORIGIN).set('Cookie', cookie)).status).toBe(422)
    expect(await readdir(uploadDir)).toEqual([])
  })
})
