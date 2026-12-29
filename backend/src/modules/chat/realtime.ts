import type { IncomingMessage, Server as HttpServer } from 'node:http'
import { SOCKET_PATH } from '@bozor/shared'
import { createAdapter } from '@socket.io/redis-adapter'
import cookieParser from 'cookie-parser'
import type { Redis } from 'ioredis'
import type pg from 'pg'
import type { Logger } from 'pino'
import { Server } from 'socket.io'
import { createAuthRepository } from '../auth/auth.repository'
import { authenticate } from '../auth/auth.middleware'
import { createSessions, sessionId } from '../auth/sessions'

export interface Notifier {
  send(userIds: string[], toStaff: boolean, conversationId: string): void
  // Отключает чат одной сессии (выход) или всех сессий человека (смена пароля, «выйти везде»).
  disconnect(target: { token: string } | { userId: string }): void
}

// По сокету идёт только номер чата: сами сообщения браузер берёт из API, где доступ проверяется заново.
export function createRealtime(deps: { pool: pg.Pool; redis: Redis; corsOrigin: string; production: boolean; logger: Logger }) {
  let io: Server | null = null
  let clients: Redis[] = []
  return {
    attach(server: HttpServer): void {
      const repository = createAuthRepository(deps.pool)
      const sessions = createSessions(deps.redis)
      const cookieName = deps.production ? '__Host-sid' : 'sid'
      const allowed = new URL(deps.corsOrigin).origin
      // Через Redis событие доходит до пользователей, подключённых к другим копиям сервера.
      // Подписка начинается до готовности соединения, а при обрыве Redis команды адаптера
      // должны ждать, а не отклоняться: иначе необработанная ошибка роняет весь сервер.
      const waiting = { enableOfflineQueue: true, maxRetriesPerRequest: null }
      const publisher = deps.redis.duplicate(waiting)
      const subscriber = deps.redis.duplicate(waiting)
      clients = [publisher, subscriber]
      for (const client of clients) client.on('error', (error) => deps.logger.warn({ err: error }, 'Redis для чата недоступен'))
      io = new Server(server, {
        path: SOCKET_PATH,
        addTrailingSlash: false,
        serveClient: false,
        adapter: createAdapter(publisher, subscriber),
        // Браузер ничего не присылает, кроме служебных пакетов.
        maxHttpBufferSize: 10_000,
        // Чужой сайт не подключится с cookie пользователя.
        allowRequest: (req, done) => done(null, !req.headers.origin || req.headers.origin === allowed),
      })
      io.engine.use(cookieParser())
      io.use(async (socket, next) => {
        try {
          const request = socket.request as IncomingMessage & { cookies?: Record<string, unknown> }
          const token = request.cookies?.[cookieName]
          const signed = await authenticate(
            { repository, sessions, cookieName, production: deps.production },
            typeof token === 'string' ? token : undefined,
            // Чат переподключается сам, это не действие человека.
            false,
          )
          if (!signed) return next(new Error('unauthorized'))
          const { user } = signed
          void socket.join([`user:${user.id}`, `session:${sessionId(token as string)}`, ...(user.roles.includes('admin') ? ['staff'] : [])])
          next()
        } catch (error) {
          deps.logger.warn({ err: error }, 'подключение к чату не удалось')
          next(new Error('unavailable'))
        }
      })
    },
    send(userIds: string[], toStaff: boolean, conversationId: string): void {
      const rooms = [...userIds.map((id) => `user:${id}`), ...(toStaff ? ['staff'] : [])]
      io?.to(rooms).emit('chat', { conversationId })
    },
    // Через Redis-адаптер отключаются и соединения с другими копиями сервера.
    disconnect(target: { token: string } | { userId: string }): void {
      const room = 'token' in target ? `session:${sessionId(target.token)}` : `user:${target.userId}`
      io?.in(room).disconnectSockets(true)
    },
    // Отключает всех, чтобы HTTP-сервер мог остановиться.
    close(): void {
      io?.disconnectSockets(true)
      io?.engine.close()
      for (const client of clients) client.disconnect()
    },
  }
}
