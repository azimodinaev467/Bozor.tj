import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { sha256, solve } from '../lib/pow'

const hex = (words: Uint32Array) => [...words].map((word) => word.toString(16).padStart(8, '0')).join('')
const node = (text: string) => createHash('sha256').update(text).digest('hex')

describe('задача перед отправкой SMS', () => {
  it('браузер считает тот же SHA-256, что и сервер', () => {
    for (const text of ['', 'abc', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(200), 'привет:42']) expect(hex(sha256(text))).toBe(node(text))
  })

  it('найденное решение проходит проверку', async () => {
    const nonce = await solve('challenge', 12)
    expect(node(`challenge:${nonce}`)).toMatch(/^000/)
  })
})
