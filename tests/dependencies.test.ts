import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('пакеты без известных дыр', () => {
  it('Next.js собирает стили исправленным postcss (8.5.23 или новее)', () => {
    const require = createRequire(import.meta.url)
    const fromNext = createRequire(dirname(require.resolve('next/package.json')) + '/package.json')
    const { version } = JSON.parse(readFileSync(fromNext.resolve('postcss/package.json'), 'utf8')) as { version: string }
    const [major = 0, minor = 0, patch = 0] = version.split('.').map(Number)
    expect(major * 1e6 + minor * 1e3 + patch).toBeGreaterThanOrEqual(8_005_023)
  })
})
