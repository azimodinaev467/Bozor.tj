import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

interface Config {
  poweredByHeader: boolean
  headers(): Promise<{ source: string; headers: { key: string; value: string }[] }[]>
}
const config = createRequire(import.meta.url)('../next.config.js') as Config

describe('запуск сайта', () => {
  it('слушает только этот компьютер', () => {
    const { scripts } = createRequire(import.meta.url)('../package.json') as { scripts: Record<string, string> }
    for (const name of ['dev', 'start']) expect(scripts[name], name).toMatch(/-H 127\.0\.0\.1$/)
  })
})

describe('защитные заголовки сайта', () => {
  it('стоят на всех страницах, кроме API, и не выдают, на чём сделан сайт', async () => {
    const [rule] = await config.headers()
    const headers = Object.fromEntries(rule?.headers.map(({ key, value }) => [key, value]) ?? [])
    expect(rule?.source).toBe('/((?!api/).*)')
    expect(headers['X-Frame-Options']).toBe('DENY')
    expect(headers['Content-Security-Policy']).toContain("frame-ancestors 'none'")
    expect(headers['X-Content-Type-Options']).toBe('nosniff')
    expect(headers['Permissions-Policy']).toContain('camera=(self)')
    expect(config.poweredByHeader).toBe(false)
  })
})
