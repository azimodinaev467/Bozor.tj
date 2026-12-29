import {
  topicNames,
  type Conversation,
  type Message,
  type MessageInput,
  type Notification,
  type TicketInput,
  type TicketOrder,
  type TicketStatus,
  type Unread,
} from '@bozor/shared'
import type { Request } from 'express'
import type pg from 'pg'
import { withTransaction } from '../../db/pool'
import { AppError, ForbiddenError, NotFoundError } from '../../errors/app-error'
import type { RateLimiter } from '../../http/rate-limit'
import type { UserRecord } from '../auth/auth.repository'
import { attachmentsSql, toMedia, type MediaStorage, type SavedMedia, type StoredMedia } from '../uploads/media'
import type { Notifier } from './realtime'

const PAGE = 20
const MESSAGES = 30

type Role = Conversation['role']

interface Row {
  id: string
  type: Conversation['type']
  userId: string
  ownerId: string | null
  status: Conversation['status']
  topic: Conversation['topic']
  orderId: string | null
  shopName: string | null
  userName: string
  userPhone: string
  updatedAt: Date
  lastText: string | null
  unread: number
}

// Непрочитанное участником: чужие сообщения после его отметки. $1 — он сам.
const UNREAD_OWN = `m.sender_id <> $1 AND m.id > COALESCE(
  (SELECT p.last_read_id FROM participants p WHERE p.conversation_id = c.id AND p.user_id = $1), 0)`
// Непрочитанное поддержкой: сообщения обратившегося.
const UNREAD_STAFF = 'm.sender_id = c.user_id AND m.id > c.staff_read_id'

const select = (unread: string) => `
  SELECT c.id, c.type, c.user_id AS "userId", s.owner_id AS "ownerId", c.status, c.topic, c.order_id AS "orderId",
         s.name AS "shopName", u.name AS "userName", u.phone AS "userPhone", c.updated_at AS "updatedAt",
         (SELECT CASE WHEN m.body <> '' THEN m.body ELSE 'Фото или видео' END
            FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) AS "lastText",
         (SELECT count(*)::int FROM messages m WHERE m.conversation_id = c.id AND ${unread}) AS unread
    FROM conversations c JOIN users u ON u.id = c.user_id LEFT JOIN shops s ON s.id = c.shop_id`

// Переписку с магазином видят покупатель и магазин, обращение — автор и поддержка.
// Администратор читает переписку с магазином (разбор жалоб), но писать в неё не может.
function roleOf(user: UserRecord, row: Row): Role | null {
  if (row.userId === user.id) return row.type === 'shop' ? 'buyer' : 'author'
  if (row.type === 'shop' && row.ownerId === user.id) return 'seller'
  if (user.roles.includes('admin')) return row.type === 'support' ? 'staff' : 'observer'
  return null
}

const firstName = (name: string) => name.split(' ')[0] ?? name

function toConversation(row: Row, role: Role): Conversation {
  const titles: Record<Role, string> = {
    buyer: row.shopName ?? '',
    seller: row.userName,
    author: `Поддержка · ${row.topic ? topicNames[row.topic] : ''}`,
    staff: row.userName,
    observer: `${row.userName} и «${row.shopName}»`,
  }
  return {
    id: row.id,
    type: row.type,
    role,
    title: titles[role],
    orderId: row.orderId,
    topic: row.topic,
    status: row.status,
    person: role === 'staff' ? { name: row.userName, phone: row.userPhone } : null,
    lastText: row.lastText ?? '',
    updatedAt: row.updatedAt.toISOString(),
    unread: role === 'observer' ? 0 : row.unread,
  }
}

const duplicate = Symbol('duplicate')

export function createChatService(deps: { pool: pg.Pool; media: MediaStorage; limiter: RateLimiter; notifier: Notifier }) {
  const { pool, media, limiter, notifier } = deps

  // Чужой и несуществующий чат неотличимы.
  async function open(user: UserRecord, id: string): Promise<{ row: Row; role: Role }> {
    const staffView = user.roles.includes('admin')
    const { rows } = await pool.query<Row>(
      `${select(`CASE WHEN c.type = 'support' AND c.user_id <> $1 AND $3 THEN ${UNREAD_STAFF} ELSE ${UNREAD_OWN} END`)} WHERE c.id = $2`,
      [user.id, id, staffView],
    )
    const row = rows[0]
    const role = row && roleOf(user, row)
    if (!row || !role) throw new NotFoundError()
    return { row, role }
  }

  async function page(sql: string, values: unknown[], roleFor: (row: Row) => Role) {
    const { rows } = await pool.query<Row>(sql, values)
    const items = rows.slice(0, PAGE).map((row) => toConversation(row, roleFor(row)))
    return { items, nextCursor: rows.length > PAGE ? (items.at(-1)?.id ?? null) : null }
  }

  // Свежие сверху. Курсор — номер последнего показанного чата: время берётся из базы без потери точности.
  const tail = (cursor: string) => `AND EXISTS (SELECT 1 FROM messages m WHERE m.conversation_id = c.id)
    AND (${cursor}::bigint IS NULL OR (c.updated_at, c.id) < (SELECT x.updated_at, x.id FROM conversations x WHERE x.id = ${cursor}))
    ORDER BY c.updated_at DESC, c.id DESC LIMIT ${PAGE + 1}`

  const markRead = async (db: pg.ClientBase | pg.Pool, conversationId: string, userId: string, staff: boolean, messageId: string) => {
    if (staff)
      await db.query('UPDATE conversations SET staff_read_id = GREATEST(staff_read_id, $2::bigint) WHERE id = $1', [
        conversationId,
        messageId,
      ])
    else
      await db.query(
        `INSERT INTO participants (conversation_id, user_id, last_read_id, last_read_at) VALUES ($1, $2, $3, now())
         ON CONFLICT (conversation_id, user_id)
         DO UPDATE SET last_read_id = GREATEST(participants.last_read_id, EXCLUDED.last_read_id), last_read_at = now()`,
        [conversationId, userId, messageId],
      )
  }

  // Уведомление только о первом непрочитанном сообщении: на каждое следующее телефон не звенит.
  async function announce(client: pg.ClientBase, row: Row, senderId: string, role: Role, messageId: string) {
    const payload = { conversationId: row.id, shopName: row.shopName ?? '', ...(row.orderId ? { orderId: row.orderId } : {}) }
    const toStaff = role === 'author'
    const recipient = role === 'buyer' ? row.ownerId : row.userId
    const waiting = toStaff
      ? await client.query(
          `SELECT 1 FROM messages m JOIN conversations c ON c.id = m.conversation_id
           WHERE c.id = $1 AND m.id < $2 AND ${UNREAD_STAFF} LIMIT 1`,
          [row.id, messageId],
        )
      : await client.query(
          `SELECT 1 FROM messages m JOIN conversations c ON c.id = m.conversation_id
           WHERE m.sender_id <> $1 AND c.id = $2 AND m.id < $3 AND m.id > COALESCE(
             (SELECT p.last_read_id FROM participants p WHERE p.conversation_id = c.id AND p.user_id = $1), 0) LIMIT 1`,
          [recipient, row.id, messageId],
        )
    if (waiting.rowCount) return
    const type: Notification['type'] = toStaff ? 'support.new' : role === 'staff' ? 'support.reply' : 'message.new'
    if (toStaff)
      await client.query(
        `INSERT INTO notifications (user_id, type, payload)
         SELECT user_id, $1, $2 FROM user_roles WHERE role = 'admin' AND user_id <> $3`,
        [type, payload, senderId],
      )
    else await client.query('INSERT INTO notifications (user_id, type, payload) VALUES ($1, $2, $3)', [recipient, type, payload])
  }

  // false — это сообщение уже записано предыдущей попыткой.
  async function write(client: pg.ClientBase, row: Row, senderId: string, role: Role, input: MessageInput, files: StoredMedia[]) {
    // Сообщения одного чата пишутся по очереди: так «первое непрочитанное» определяется верно.
    await client.query('SELECT 1 FROM conversations WHERE id = $1 FOR NO KEY UPDATE', [row.id])
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO messages (conversation_id, sender_id, body, client_key) VALUES ($1, $2, $3, $4)
       ON CONFLICT (sender_id, client_key) DO NOTHING RETURNING id`,
      [row.id, senderId, input.body, input.key],
    )
    const messageId = inserted.rows[0]?.id
    if (!messageId) return false
    for (const file of files)
      await client.query('INSERT INTO attachments (message_id, file, kind, size, uploaded_by) VALUES ($1, $2, $3, $4, $5)', [
        messageId,
        file.file,
        file.kind,
        file.size,
        senderId,
      ])
    // Ответ поддержки берёт обращение в работу, новое сообщение в закрытое открывает его снова.
    await client.query(
      `UPDATE conversations SET updated_at = now(), status = CASE
         WHEN type <> 'support' THEN NULL WHEN $2 THEN 'in_progress' WHEN status = 'closed' THEN 'new' ELSE status END
       WHERE id = $1`,
      [row.id, role === 'staff'],
    )
    await markRead(client, row.id, senderId, role === 'staff', messageId)
    await announce(client, row, senderId, role, messageId)
    return true
  }

  // Событие получают все участники, включая отправителя: у него могут быть открыты другие вкладки.
  const ping = (row: Row) =>
    notifier.send([row.userId, ...(row.type === 'shop' && row.ownerId ? [row.ownerId] : [])], row.type === 'support', row.id)

  const existing = async (senderId: string, key: string) =>
    (
      await pool.query<{ id: string }>('SELECT conversation_id AS id FROM messages WHERE sender_id = $1 AND client_key = $2', [
        senderId,
        key,
      ])
    ).rows[0]

  return {
    // Чат с магазином есть только по оплаченному заказу: срок подтверждения ставится в момент оплаты.
    async openShop(user: UserRecord, orderId: string): Promise<{ id: string }> {
      const order = await pool.query<{ buyerId: string; shopId: string }>(
        `SELECT o.buyer_id AS "buyerId", o.shop_id AS "shopId" FROM orders o JOIN shops s ON s.id = o.shop_id
          WHERE o.id = $1 AND o.confirm_deadline IS NOT NULL AND (o.buyer_id = $2 OR s.owner_id = $2)`,
        [orderId, user.id],
      )
      const found = order.rows[0]
      if (!found) throw new NotFoundError()
      const { rows } = await pool.query<{ id: string }>(
        `INSERT INTO conversations (type, shop_id, user_id, order_id) VALUES ('shop', $1, $2, $3)
         ON CONFLICT (order_id) WHERE type = 'shop' DO UPDATE SET order_id = EXCLUDED.order_id RETURNING id`,
        [found.shopId, found.buyerId, orderId],
      )
      return { id: rows[0]?.id ?? '' }
    },

    async createTicket(user: UserRecord, input: TicketInput, req: Request): Promise<{ id: string }> {
      const sent = await existing(user.id, input.key)
      if (sent) return sent
      await limiter.consume(`ticket:${user.id}`, 10, 60 * 60)
      if (input.orderId) {
        const own = await pool.query(
          `SELECT 1 FROM orders o JOIN shops s ON s.id = o.shop_id
            WHERE o.id = $1 AND (o.buyer_id = $2 OR (s.owner_id = $2 AND o.confirm_deadline IS NOT NULL))`,
          [input.orderId, user.id],
        )
        if (!own.rowCount) throw new NotFoundError()
      }
      const files = media.count(req) ? await media.save(req) : []
      try {
        const row = await withTransaction(pool, async (client) => {
          const created = await client.query<{ id: string }>(
            `INSERT INTO conversations (type, user_id, order_id, topic, status) VALUES ('support', $1, $2, $3, 'new') RETURNING id`,
            [user.id, input.orderId, input.topic],
          )
          const ticket: Row = {
            id: created.rows[0]?.id ?? '',
            type: 'support',
            userId: user.id,
            ownerId: null,
            status: 'new',
            topic: input.topic,
            orderId: input.orderId,
            shopName: null,
            userName: user.name,
            userPhone: user.phone,
            updatedAt: new Date(),
            lastText: null,
            unread: 0,
          }
          // Откатывает и только что созданное обращение.
          if (!(await write(client, ticket, user.id, 'author', input, files))) throw duplicate
          return ticket
        })
        ping(row)
        return { id: row.id }
      } catch (error) {
        await media.remove(files)
        const found = error === duplicate ? await existing(user.id, input.key) : undefined
        if (found) return found
        throw error
      }
    },

    // Проверка до приёма файлов: писать в этот чат может не каждый.
    async canWrite(user: UserRecord, id: string): Promise<void> {
      if ((await open(user, id)).role === 'observer') throw new ForbiddenError()
    },

    async send(user: UserRecord, id: string, input: MessageInput, req: Request): Promise<void> {
      const { row, role } = await open(user, id)
      if (role === 'observer') throw new ForbiddenError()
      await limiter.consume(`message:${user.id}`, 30, 60)
      const count = media.count(req)
      if (!input.body && !count) throw new AppError(422, 'EMPTY', 'Напишите сообщение или приложите файл')
      if (count) await limiter.consume(`message-files:${user.id}`, 30, 60 * 60)
      const files = count ? await media.save(req) : []
      let written: boolean
      try {
        written = await withTransaction(pool, (client) => write(client, row, user.id, role, input, files))
      } catch (error) {
        await media.remove(files)
        throw error
      }
      if (!written) return media.remove(files)
      ping(row)
    },

    async get(user: UserRecord, id: string): Promise<Conversation> {
      const { row, role } = await open(user, id)
      return toConversation(row, role)
    },

    // Страницы идут от новых к старым.
    async messages(user: UserRecord, id: string, cursor?: string): Promise<{ items: Message[]; nextCursor: string | null }> {
      const { row, role } = await open(user, id)
      const { rows } = await pool.query<{
        id: string
        body: string
        senderId: string
        createdAt: Date
        files: SavedMedia[] | null
      }>(
        `SELECT m.id, m.body, m.sender_id AS "senderId", m.created_at AS "createdAt", ${attachmentsSql('message_id', 'm.id')} AS files
           FROM messages m WHERE m.conversation_id = $1 AND ($2::bigint IS NULL OR m.id < $2) ORDER BY m.id DESC LIMIT $3`,
        [row.id, cursor ?? null, MESSAGES + 1],
      )
      const watching = role === 'staff' || role === 'observer'
      const items = rows.slice(0, MESSAGES).map((message): Message => {
        const fromUser = message.senderId === row.userId
        return {
          id: message.id,
          body: message.body,
          files: toMedia(message.files),
          mine: watching ? !fromUser : message.senderId === user.id,
          author: fromUser ? firstName(row.userName) : (row.shopName ?? 'Поддержка'),
          createdAt: message.createdAt.toISOString(),
        }
      })
      return { items, nextCursor: rows.length > MESSAGES ? (items.at(-1)?.id ?? null) : null }
    },

    async read(user: UserRecord, id: string): Promise<void> {
      const { row, role } = await open(user, id)
      if (role === 'observer') return
      const last = await pool.query<{ id: string | null }>('SELECT max(id) AS id FROM messages WHERE conversation_id = $1', [row.id])
      const messageId = last.rows[0]?.id
      if (!messageId) return
      await markRead(pool, row.id, user.id, role === 'staff', messageId)
      await pool.query(
        `UPDATE notifications SET read_at = now()
          WHERE user_id = $1 AND read_at IS NULL AND type IN ('message.new', 'support.new', 'support.reply')
            AND payload->>'conversationId' = $2`,
        [user.id, row.id],
      )
    },

    // «mine» — всё, что считает цифра в меню «Чаты»: покупки, свои обращения и покупатели своего магазина.
    list(user: UserRecord, side: 'mine' | 'seller', cursor?: string) {
      const shop = "c.type = 'shop' AND s.owner_id = $1"
      const where = side === 'seller' ? shop : `(c.user_id = $1 OR (${shop}))`
      return page(`${select(UNREAD_OWN)} WHERE ${where} ${tail('$2')}`, [user.id, cursor ?? null], (row) =>
        row.userId !== user.id ? 'seller' : row.type === 'shop' ? 'buyer' : 'author',
      )
    },

    tickets(status?: TicketStatus, cursor?: string) {
      return page(
        `${select(UNREAD_STAFF)} WHERE c.type = 'support' AND ($1::text IS NULL OR c.status = $1) ${tail('$2')}`,
        [status ?? null, cursor ?? null],
        () => 'staff',
      )
    },

    async setStatus(adminId: string, id: string, status: TicketStatus): Promise<void> {
      const userId = await withTransaction(pool, async (client) => {
        const changed = await client.query<{ userId: string }>(
          `UPDATE conversations SET status = $2 WHERE id = $1 AND type = 'support' RETURNING user_id AS "userId"`,
          [id, status],
        )
        if (!changed.rows[0]) throw new NotFoundError()
        await client.query(
          "INSERT INTO audit_log (actor_id, action, entity, entity_id, details) VALUES ($1, 'ticket.status', 'ticket', $2, $3)",
          [adminId, id, { status }],
        )
        return changed.rows[0].userId
      })
      notifier.send([userId], true, id)
    },

    async unread(user: UserRecord): Promise<Unread> {
      const count = (where: string, unread: string) =>
        `(SELECT count(*)::int FROM conversations c JOIN messages m ON m.conversation_id = c.id
           LEFT JOIN shops s ON s.id = c.shop_id WHERE ${where} AND ${unread})`
      const { rows } = await pool.query<Unread>(
        `SELECT ${count('c.user_id = $1', UNREAD_OWN)} AS buyer,
                ${count("c.type = 'shop' AND s.owner_id = $1", UNREAD_OWN)} AS seller,
                ${count("$2 AND c.type = 'support' AND c.user_id <> $1", UNREAD_STAFF)} AS staff`,
        [user.id, user.roles.includes('admin')],
      )
      return rows[0] ?? { buyer: 0, seller: 0, staff: 0 }
    },

    async ticketOrders(user: UserRecord): Promise<TicketOrder[]> {
      const { rows } = await pool.query<{ id: string; side: TicketOrder['side']; shopName: string; total: string; createdAt: Date }>(
        `SELECT o.id, CASE WHEN o.buyer_id = $1 THEN 'purchase' ELSE 'sale' END AS side, s.name AS "shopName",
                o.subtotal + o.delivery_price AS total, o.created_at AS "createdAt"
           FROM orders o JOIN shops s ON s.id = o.shop_id
          WHERE o.buyer_id = $1 OR (s.owner_id = $1 AND o.confirm_deadline IS NOT NULL)
          ORDER BY o.id DESC LIMIT 50`,
        [user.id],
      )
      return rows.map((row) => ({ ...row, total: Number(row.total), createdAt: row.createdAt.toISOString() }))
    },
  }
}
export type ChatService = ReturnType<typeof createChatService>
