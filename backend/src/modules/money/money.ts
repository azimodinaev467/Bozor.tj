import { HOLD_DAYS, type AdminPayout, type Balance, type Settings } from '@bozor/shared'
import type pg from 'pg'
import { withTransaction } from '../../db/pool'
import { AppError, NotFoundError } from '../../errors/app-error'

const PAGE = 20

export async function holdDays(db: pg.ClientBase | pg.Pool): Promise<number> {
  const { rows } = await db.query<{ value: number }>("SELECT value FROM settings WHERE key = 'hold_days'")
  return rows[0]?.value ?? HOLD_DAYS
}

// Деньги за полученный заказ: доступны продавцу, когда пройдёт срок жалобы. Один раз на заказ.
export async function recordSale(client: pg.ClientBase, order: { id: string; shopId: string }) {
  await client.query(
    `INSERT INTO ledger_entries (shop_id, order_id, type, amount, available_at)
     SELECT shop_id, id, 'sale', subtotal + delivery_price, now() + make_interval(days => $2) FROM orders
      WHERE id = $1 AND subtotal + delivery_price > 0
         ON CONFLICT DO NOTHING`,
    [order.id, await holdDays(client)],
  )
}

// Заморожены записи заказа с открытой жалобой. У выплат нет заказа, они всегда уменьшают доступное.
// На время выплаты смотреть нельзя: now() — начало транзакции, и отметка, ждавшая на блокировке,
// сочла бы только что записанную выплату будущей и выплатила бы деньги второй раз.
const SUMS = `
  COALESCE(sum(l.amount) FILTER (WHERE f.frozen), 0) AS frozen,
  COALESCE(sum(l.amount) FILTER (WHERE NOT f.frozen AND l.type <> 'payout' AND l.available_at > now()), 0) AS waiting,
  COALESCE(sum(l.amount) FILTER (WHERE NOT f.frozen AND (l.type = 'payout' OR l.available_at <= now())), 0) AS available,
  COALESCE(-sum(l.amount) FILTER (WHERE l.type = 'payout'), 0) AS paid
  FROM ledger_entries l
  CROSS JOIN LATERAL (SELECT EXISTS (SELECT 1 FROM reports r WHERE r.order_id = l.order_id AND r.status = 'open') AS frozen) f`

interface Sums {
  frozen: string
  waiting: string
  available: string
  paid: string
}
const numbers = (row: Sums) => ({
  frozen: Number(row.frozen),
  waiting: Number(row.waiting),
  available: Number(row.available),
  paid: Number(row.paid),
})

export function createMoneyService(pool: pg.Pool) {
  const sums = async (db: pg.ClientBase | pg.Pool, shopId: string) => {
    const { rows } = await db.query<Sums>(`SELECT ${SUMS} WHERE l.shop_id = $1`, [shopId])
    return numbers(rows[0] as Sums)
  }
  return {
    async balance(userId: string): Promise<Balance> {
      const { rows } = await pool.query<{ id: string }>('SELECT id FROM shops WHERE owner_id = $1', [userId])
      const shop = rows[0]
      if (!shop) throw new NotFoundError()
      return { ...(await sums(pool, shop.id)), holdDays: await holdDays(pool) }
    },

    async payouts(cursor?: string): Promise<{ items: AdminPayout[]; nextCursor: string | null }> {
      const { rows } = await pool.query<Sums & { shopId: string; shopName: string; ownerName: string; ownerPhone: string }>(
        `SELECT s.id AS "shopId", s.name AS "shopName", u.name AS "ownerName", u.phone AS "ownerPhone", m.*
         FROM shops s JOIN users u ON u.id = s.owner_id
         CROSS JOIN LATERAL (SELECT ${SUMS} WHERE l.shop_id = s.id) m
         WHERE ($1::bigint IS NULL OR s.id < $1) AND EXISTS (SELECT 1 FROM ledger_entries e WHERE e.shop_id = s.id)
         ORDER BY s.id DESC LIMIT $2`,
        [cursor ?? null, PAGE + 1],
      )
      const items = rows.slice(0, PAGE).map((row) => ({ ...row, ...numbers(row) }))
      return { items, nextCursor: rows.length > PAGE ? (items.at(-1)?.shopId ?? null) : null }
    },

    // Администратор перевёл деньги вручную и отмечает это. Сумма должна совпасть с той, что он видел.
    async pay(adminId: string, shopId: string, amount: number): Promise<void> {
      await withTransaction(pool, async (client) => {
        // Две отметки подряд и новая жалоба ждут друг друга на строке магазина.
        const { rows } = await client.query<{ ownerId: string }>(
          'SELECT owner_id AS "ownerId" FROM shops WHERE id = $1 FOR NO KEY UPDATE',
          [shopId],
        )
        if (!rows[0]) throw new NotFoundError()
        if (rows[0].ownerId === adminId) throw new AppError(403, 'OWN_SHOP', 'Выплату своему магазину должен отмечать другой администратор')
        const { available } = await sums(client, shopId)
        if (available <= 0 || Math.round(available * 100) !== Math.round(amount * 100))
          throw new AppError(409, 'AMOUNT_CHANGED', 'Сумма к выплате изменилась. Обновите список')
        const payout = await client.query<{ id: string }>(
          `INSERT INTO payouts (shop_id, amount, details, status, processed_by, processed_at)
           VALUES ($1, $2, 'Тестовая выплата: отмечена вручную', 'paid', $3, now()) RETURNING id`,
          [shopId, available.toFixed(2), adminId],
        )
        await client.query(
          "INSERT INTO ledger_entries (shop_id, payout_id, type, amount, available_at) VALUES ($1, $2, 'payout', $3, now())",
          [shopId, payout.rows[0]?.id, (-available).toFixed(2)],
        )
        await client.query(
          "INSERT INTO audit_log (actor_id, action, entity, entity_id, details) VALUES ($1, 'payout.paid', 'shop', $2, $3)",
          [adminId, shopId, { amount: available }],
        )
      })
    },

    async settings(): Promise<Settings> {
      return { holdDays: await holdDays(pool) }
    },

    // Новый срок действует для заказов, полученных после изменения.
    async saveSettings(adminId: string, settings: Settings): Promise<void> {
      await withTransaction(pool, async (client) => {
        await client.query(
          `INSERT INTO settings (key, value, updated_by) VALUES ('hold_days', to_jsonb($1::int), $2)
           ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
          [settings.holdDays, adminId],
        )
        await client.query(
          "INSERT INTO audit_log (actor_id, action, entity, entity_id, details) VALUES ($1, 'settings.changed', 'settings', 'hold_days', $2)",
          [adminId, settings],
        )
      })
    },
  }
}
export type MoneyService = ReturnType<typeof createMoneyService>
