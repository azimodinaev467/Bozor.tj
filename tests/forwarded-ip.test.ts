import { createServer, get } from 'node:http'
import type { AddressInfo } from 'node:net'
import { describe, expect, it } from 'vitest'
import { installForwardedIp } from '../lib/server/forwarded-ip'

const seenBy = async (headers: Record<string, string>) => {
  let seen: string | string[] | undefined
  const server = createServer((req, res) => {
    seen = req.headers['x-forwarded-for']
    res.end()
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const { port } = server.address() as AddressInfo
  await new Promise<void>((done, fail) => {
    get({ host: '127.0.0.1', port, headers }, (res) => res.resume().on('end', done)).on('error', fail)
  })
  server.close()
  return seen
}

describe('настоящий адрес посетителя', () => {
  it('дописывается в конец, выдуманный заголовок не может его заменить', async () => {
    installForwardedIp()
    installForwardedIp() // повторный вызов не дописывает адрес дважды
    expect(await seenBy({})).toBe('127.0.0.1')
    expect(await seenBy({ 'x-forwarded-for': '8.8.8.8' })).toBe('8.8.8.8, 127.0.0.1')
  })
})
