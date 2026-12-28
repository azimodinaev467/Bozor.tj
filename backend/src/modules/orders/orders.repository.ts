import type { DeliveryInput, DeliveryType, Notification, OrderStatus } from '@bozor/shared'
import type pg from 'pg'
import { VISIBLE, FROM } from '../products/products.repository'
import { attachmentsSql, type SavedMedia } from '../uploads/media'

const PAGE = 20

export interface Line {
  productId: string
  title: string
  price: string
  qty: number
  stock: number | null
  shopId: string
  shopName: string
  shopAddress: string
}
export interface Option {
  shopId: string
  type: DeliveryType
  price: string
  areas: string | null
}
export interface OrderRow {
  id: string
  status: OrderStatus
  subtotal: string
  deliveryPrice: string
  deliveryType: DeliveryType
  contact: { name: string; phone: string; address: string }
  createdAt: Date
  confirmDeadline: Date | null
  deliverDeadline: Date | null
  arrivedAt: Date | null
  cancelReason: string | null
  checkoutId: string
  buyerId: string
  shopId: string
  ownerId: string
  shopName: string
  shopSlug: string
  shopAddress: string
  shopPhone: string
  nonce: string
  shopBlocked: boolean
  deliveredAt: Date | null
  disputed: boolean
  // До этого времени принимается жалоба; потом деньги доступны продавцу.
  holdUntil: Date | null
  complaint: {
    kind: 'not_received' | 'problem'
    status: 'open' | 'resolved' | 'rejected'
    reason: string
    item: string | null
    refundAmount: number | null
    note: string | null
    createdAt: string
    files: SavedMedia[] | null
  } | null
  items: {
    id: string
    productId: string
    title: string
    price: number
    qty: number
    review: { rating: number; body: string; hidden: boolean; files: SavedMedia[] | null } | null
  }[]
  refunded: boolean
}

const ORDER = `
  SELECT o.id, o.status, o.subtotal, o.delivery_price AS "deliveryPrice", o.delivery_type AS "deliveryType",
         o.delivery_address AS contact, o.created_at AS "createdAt", o.confirm_deadline AS "confirmDeadline",
         o.deliver_deadline AS "deliverDeadline", o.arrived_at AS "arrivedAt", o.cancel_reason AS "cancelReason",
         o.checkout_id AS "checkoutId", o.buyer_id AS "buyerId", o.shop_id AS "shopId", s.owner_id AS "ownerId",
         s.name AS "shopName", s.slug AS "shopSlug", s.city || ', ' || s.address AS "shopAddress", s.phone AS "shopPhone",
         o.delivery_nonce AS nonce, s.status = 'blocked' AS "shopBlocked", o.delivered_at AS "deliveredAt",
         EXISTS (SELECT 1 FROM reports c WHERE c.order_id = o.id AND c.status = 'open') AS disputed,
         (SELECT l.available_at FROM ledger_entries l WHERE l.order_id = o.id AND l.type = 'sale') AS "holdUntil",
         (SELECT json_build_object('kind', c.kind, 'status', c.status, 'reason', c.reason, 'item', t.title,
                                   'refundAmount', c.refund_amount, 'note', c.decision_note, 'createdAt', c.created_at,
                                   'files', ${attachmentsSql('report_id', 'c.id')})
            FROM reports c LEFT JOIN order_items t ON t.id = c.order_item_id WHERE c.order_id = o.id) AS complaint,
         (SELECT json_agg(json_build_object(
                   'id', i.id::text, 'productId', i.product_id::text, 'title', i.title, 'price', i.price, 'qty', i.qty,
                   'review', (SELECT json_build_object('rating', v.rating, 'body', v.body, 'hidden', v.hidden_at IS NOT NULL,
                                                       'files', ${attachmentsSql('review_id', 'v.id')})
                                FROM reviews v WHERE v.order_item_id = i.id))
                 ORDER BY i.id) FROM order_items i WHERE i.order_id = o.id) AS items,
         EXISTS (SELECT 1 FROM refunds r WHERE r.order_id = o.id AND r.status = 'done') AS refunded
  FROM orders o JOIN shops s ON s.id = o.shop_id`

// Строки корзины, которые сейчас можно купить. lock: товар занят до конца транзакции,
// поэтому двое не купят последний.
export async function cartLines(db: pg.ClientBase | pg.Pool, userId: string, lock = false): Promise<Line[]> {
  const { rows } = await db.query<Line>(
    `SELECT p.id AS "productId", p.title, p.price, x.qty, p.stock, s.id AS "shopId", s.name AS "shopName",
            s.city || ', ' || s.address AS "shopAddress"
     ${FROM} JOIN cart_items x ON x.product_id = p.id
     WHERE x.user_id = $1 AND s.owner_id <> x.user_id AND ${VISIBLE} ORDER BY p.id ${lock ? 'FOR UPDATE OF p' : ''}`,
    [userId],
  )
  return rows
}

export async function deliveryOptions(db: pg.ClientBase | pg.Pool, shopIds: string[]): Promise<Option[]> {
  const { rows } = await db.query<Option>(
    'SELECT shop_id AS "shopId", type, price, areas FROM delivery_options WHERE shop_id = ANY($1) ORDER BY type',
    [shopIds],
  )
  return rows
}

// Остаток NULL означает, что он не считается.
export async function takeStock(client: pg.ClientBase, orderId: string) {
  await client.query(
    'UPDATE products p SET stock = p.stock - i.qty FROM order_items i WHERE i.order_id = $1 AND p.id = i.product_id AND p.stock IS NOT NULL',
    [orderId],
  )
}
export async function returnStock(client: pg.ClientBase, orderId: string) {
  await client.query(
    'UPDATE products p SET stock = p.stock + i.qty FROM order_items i WHERE i.order_id = $1 AND p.id = i.product_id AND p.stock IS NOT NULL',
    [orderId],
  )
}

export async function history(client: pg.ClientBase, orderId: string, status: OrderStatus, userId: string | null) {
  await client.query('INSERT INTO order_status_history (order_id, status, changed_by) VALUES ($1, $2, $3)', [orderId, status, userId])
}

export async function notify(
  client: pg.ClientBase,
  userId: string,
  type: Notification['type'],
  order: { id: string; shopName: string },
  reason?: string,
) {
  await client.query('INSERT INTO notifications (user_id, type, payload) VALUES ($1, $2, $3)', [
    userId,
    type,
    { orderId: order.id, shopName: order.shopName, ...(reason ? { reason } : {}) },
  ])
}

export async function orderRows(db: pg.ClientBase | pg.Pool, where: string, values: unknown[]): Promise<OrderRow[]> {
  const { rows } = await db.query<OrderRow>(`${ORDER} WHERE ${where}`, values)
  return rows
}

export function createOrdersRepository(pool: pg.Pool) {
  const page = async (column: 'o.buyer_id' | 's.owner_id', userId: string, hidden: OrderStatus[], cursor?: string) => {
    const rows = await orderRows(
      pool,
      `${column} = $1 AND o.status <> ALL($2) AND ($3::bigint IS NULL OR o.id < $3) ORDER BY o.id DESC LIMIT $4`,
      [userId, hidden, cursor ?? null, PAGE + 1],
    )
    const items = rows.slice(0, PAGE)
    return { items, nextCursor: rows.length > PAGE ? (items.at(-1)?.id ?? null) : null }
  }
  return {
    // Неоплаченные отменённые заказы не показываются никому.
    listOfBuyer: (userId: string, cursor?: string) => page('o.buyer_id', userId, ['cancelled'], cursor),
    listOfSeller: (userId: string, cursor?: string) => page('s.owner_id', userId, ['cancelled', 'awaiting_payment'], cursor),
    ofBuyer: async (userId: string, id: string) => (await orderRows(pool, 'o.id = $1 AND o.buyer_id = $2', [id, userId]))[0],
    ofSeller: async (userId: string, id: string) =>
      (await orderRows(pool, "o.id = $1 AND s.owner_id = $2 AND o.status NOT IN ('cancelled', 'awaiting_payment')", [id, userId]))[0],

    // Подтверждённые и ещё не полученные заказы всех магазинов, самые старые первыми.
    async waiting(cursor?: string, id?: string) {
      const rows = await orderRows(
        pool,
        `o.status = 'processing' AND ($1::bigint IS NULL OR o.id > $1) AND ($2::bigint IS NULL OR o.id = $2) ORDER BY o.id LIMIT $3`,
        [cursor ?? null, id ?? null, PAGE + 1],
      )
      const items = rows.slice(0, PAGE)
      return { items, nextCursor: rows.length > PAGE ? (items.at(-1)?.id ?? null) : null }
    },
    find: async (id: string) => (await orderRows(pool, "o.id = $1 AND o.status NOT IN ('cancelled', 'awaiting_payment')", [id]))[0],

    async checkout(userId: string, id: string) {
      const { rows } = await pool.query<{
        id: string
        total: string
        status: 'pending' | 'paid' | 'expired' | 'refund_required' | 'refunded'
        expiresAt: Date
      }>('SELECT id, total, status, expires_at AS "expiresAt" FROM checkouts WHERE id = $1 AND user_id = $2', [id, userId])
      return rows[0]
    },

    async delivery(userId: string): Promise<{ shopId: string; options: Option[] } | null> {
      const shop = await pool.query<{ id: string }>('SELECT id FROM shops WHERE owner_id = $1', [userId])
      const shopId = shop.rows[0]?.id
      return shopId ? { shopId, options: await deliveryOptions(pool, [shopId]) } : null
    },

    async saveDelivery(client: pg.ClientBase, shopId: string, input: DeliveryInput) {
      await client.query('DELETE FROM delivery_options WHERE shop_id = $1', [shopId])
      if (input.selfDelivery)
        await client.query("INSERT INTO delivery_options (shop_id, type, price, areas) VALUES ($1, 'delivery', $2, $3)", [
          shopId,
          input.price.replace(',', '.') || '0',
          input.areas,
        ])
      if (input.pickup) await client.query("INSERT INTO delivery_options (shop_id, type) VALUES ($1, 'pickup')", [shopId])
    },
  }
}
export type OrdersRepository = ReturnType<typeof createOrdersRepository>
