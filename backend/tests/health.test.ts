import { healthSchema } from '@bozor/shared'
import type { Redis } from 'ioredis'
import type pg from 'pg'
import { pino } from 'pino'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app'
import type { HealthRepository } from '../src/modules/health/health.repository'

const up = async () => {}
const down = async () => {
  throw new Error('нет соединения')
}
const appWith = (health: HealthRepository) =>
  createApp({
    // Эти тесты не трогают базу, Redis и SMS.
    pool: {} as pg.Pool,
    redis: {} as Redis,
    sms: { send: async () => ({ msgId: null }) },
    codeSecret: 'x'.repeat(32),
    production: false,
    uploadDir: 'uploads-test',
    corsOrigin: 'http://localhost:3000',
    logger: pino({ level: 'silent' }),
    health,
  })

describe('GET /health', () => {
  it('200, когда база и Redis отвечают', async () => {
    const response = await request(appWith({ pingDatabase: up, pingRedis: up })).get('/health')
    expect(response.status).toBe(200)
    expect(healthSchema.parse(response.body.data).status).toBe('ok')
  })

  it('503 и указывает, что именно недоступно', async () => {
    const response = await request(appWith({ pingDatabase: up, pingRedis: down })).get('/api/v1/health')
    expect(response.status).toBe(503)
    expect(response.body.data.checks).toEqual({ database: 'up', redis: 'down' })
  })
})

describe('ошибки и безопасность', () => {
  const app = appWith({ pingDatabase: up, pingRedis: up })

  it('неизвестный адрес: 404 в общем формате', async () => {
    const response = await request(app).get('/api/v1/nope')
    expect(response.status).toBe(404)
    expect(response.body.error.code).toBe('NOT_FOUND')
  })

  it('сломанный JSON: 400, без подробностей сервера', async () => {
    const response = await request(app)
      .post('/api/v1/nope')
      .set('Origin', 'http://localhost:3000')
      .set('Content-Type', 'application/json')
      .send('{')
    expect(response.status).toBe(400)
    expect(JSON.stringify(response.body)).not.toContain('SyntaxError')
  })

  it('защитные заголовки и CORS только для своего домена', async () => {
    const response = await request(app).get('/health').set('Origin', 'https://evil.example')
    expect(response.headers['x-content-type-options']).toBe('nosniff')
    expect(response.headers['x-powered-by']).toBeUndefined()
    expect(response.headers['access-control-allow-origin']).not.toBe('https://evil.example')
  })
})
