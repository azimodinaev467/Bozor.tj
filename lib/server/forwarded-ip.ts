import { Server, type IncomingMessage } from 'node:http'

// Next.js пересылает запрос в API с тем заголовком X-Forwarded-For, что прислал посетитель,
// и без своего: для API все посетители выглядят одним адресом, а заголовок можно выдумать.
// Дописываем в конец настоящий адрес соединения — API берёт его, а не присланный.
export function appendRemoteAddress(req: IncomingMessage): void {
  const remote = req.socket.remoteAddress
  if (!remote) return
  const sent = req.headers['x-forwarded-for']
  req.headers['x-forwarded-for'] = sent ? `${String(sent)}, ${remote}` : remote
}

const installed = Symbol.for('bozor.forwarded-ip')

export function installForwardedIp(): void {
  const proto = Server.prototype as Server & { [installed]?: true }
  if (proto[installed]) return
  proto[installed] = true
  const emit = proto.emit as (this: Server, event: string | symbol, ...args: unknown[]) => boolean
  proto.emit = function (this: Server, event: string | symbol, ...args: unknown[]) {
    if (event === 'request' || event === 'upgrade') appendRemoteAddress(args[0] as IncomingMessage)
    return emit.call(this, event, ...args)
  } as Server['emit']
}
