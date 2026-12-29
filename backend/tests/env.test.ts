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

  it('без NODE_ENV сервер боевой: без настроек SMS он не запустится', () => {
    const forgotten = { ...valid, NODE_ENV: undefined }
    expect(() => loadEnv(forgotten)).toThrow('OSONSMS_TOKEN')
  })

  it('тестовая оплата только по отдельной настройке и никогда в production', () => {
    expect(loadEnv(valid).TEST_PAYMENTS).toBe(false)
    expect(loadEnv({ ...valid, TEST_PAYMENTS: 'on' }).TEST_PAYMENTS).toBe(true)
    const sms = { OSONSMS_LOGIN: 'a', OSONSMS_TOKEN: 'b', OSONSMS_SENDER: 'c' }
    expect(() => loadEnv({ ...valid, ...sms, NODE_ENV: 'production', TEST_PAYMENTS: 'on' })).toThrow('TEST_PAYMENTS')
  })

  it('API по умолчанию виден только этому компьютеру', () => {
    expect(loadEnv(valid).HOST).toBe('127.0.0.1')
  })

  it('по умолчанию X-Forwarded-For верят только этому же серверу', () => {
    expect(loadEnv(valid)).toMatchObject({ TRUST_PROXY: '127.0.0.1, ::1', SMS_DAILY_LIMIT: 1000 })
  })
})
