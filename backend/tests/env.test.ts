import { describe, expect, it } from 'vitest'
import { loadEnv } from '../src/config/env'

describe('переменные окружения', () => {
  it('ошибка называет переменную, но не показывает значение', () => {
    const load = () => loadEnv({ DATABASE_URL: 'secret-value', REDIS_URL: 'redis://localhost', CORS_ORIGIN: 'http://localhost:3000' })
    expect(load).toThrow('DATABASE_URL')
    expect(load).not.toThrow('secret-value')
  })
})
