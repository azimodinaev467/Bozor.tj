import { describe, expect, it } from 'vitest'
import { loadEnv } from '../src/config/env'

const valid = {
  DATABASE_URL: 'postgres://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost',
  CORS_ORIGIN: 'http://localhost:3000',
  CODE_SECRET: 'x'.repeat(32),
  NODE_ENV: 'development',
}

describe('переменные окружения', () => {
  it('ошибка называет переменную, но не показывает значение', () => {
    const load = () => loadEnv({ DATABASE_URL: 'secret-value', REDIS_URL: 'redis://localhost', CORS_ORIGIN: 'http://localhost:3000' })
    expect(load).toThrow('DATABASE_URL')
    expect(load).not.toThrow('secret-value')
  })

  it('по умолчанию X-Forwarded-For верят только этому же серверу', () => {
    expect(loadEnv(valid)).toMatchObject({ TRUST_PROXY: '127.0.0.1, ::1', SMS_DAILY_LIMIT: 1000 })
  })
})
