import { slugify, type AdminApplication, type AdminShop, type ApplicationStatus, type Delivery, type SellerShop } from '@bozor/shared'
import type pg from 'pg'
import { withTransaction } from '../../db/pool'
import { logoUrl } from '../uploads/images'
import { addNotification } from '../notifications/notifications.repository'

const PAGE = 20

export interface NewApplication {
  userId: string
  shopName: string
  categoryId: string
  city: string
  address: string
  phone: string
  description: string
  logo: string | null
  delivery: Delivery
}

interface ApplicationRow extends Omit<AdminApplication, 'createdAt' | 'logoUrl' | 'applicant'> {
  createdAt: Date
  logo: string | null
  applicantName: string
  applicantPhone: string
}

const SELECT = `
  SELECT a.id, a.status, a.reject_reason AS "rejectReason", a.shop_name AS "shopName", a.category_id AS "categoryId",
         c.name AS category, a.city, a.address, a.phone, a.description, a.logo, a.delivery, a.created_at AS "createdAt",
         u.name AS "applicantName", u.phone AS "applicantPhone"
  FROM seller_applications a
  JOIN categories c ON c.id = a.category_id
  JOIN users u ON u.id = a.user_id`

const toApplication = ({ logo, createdAt, applicantName, applicantPhone, ...row }: ApplicationRow): AdminApplication => ({
  ...row,
  logoUrl: logoUrl(logo),
  createdAt: createdAt.toISOString(),
  applicant: { name: applicantName, phone: applicantPhone },
})

export const shopSlug = (name: string, id: string) => `${slugify(name) || 'shop'}-${id}`

const MANUAL_PLAN = 'Вручную (проверка)'

// Действующая подписка магазина: конец срока или NULL.
export const subscriptionUntil = (shopId: string) =>
  `(SELECT max(ends_at) FROM subscriptions WHERE shop_id = ${shopId} AND status = 'active' AND starts_at <= now() AND ends_at > now())`

export function createSellersRepository(pool: pg.Pool) {
  return {
    async categoryExists(id: string): Promise<boolean> {
      return (await pool.query('SELECT 1 FROM categories WHERE id = $1 AND active', [id])).rowCount === 1
    },
    async hasShop(userId: string): Promise<boolean> {
      return (await pool.query('SELECT 1 FROM shops WHERE owner_id = $1', [userId])).rowCount === 1
    },
    // Вторую заявку «на проверке» не пропускает уникальный индекс в базе.
    async create(a: NewApplication): Promise<string | undefined> {
      const { rows } = await pool.query<{ id: string }>(
        `INSERT INTO seller_applications
           (user_id, shop_name, category_id, city, address, phone, description, logo, delivery, rules_accepted_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now())
         ON CONFLICT (user_id) WHERE status = 'pending' DO NOTHING RETURNING id`,
        [a.userId, a.shopName, a.categoryId, a.city, a.address, a.phone, a.description, a.logo, a.delivery],
      )
      return rows[0]?.id
    },
    async latestOf(userId: string): Promise<AdminApplication | null> {
      const { rows } = await pool.query<ApplicationRow>(`${SELECT} WHERE a.user_id = $1 ORDER BY a.id DESC LIMIT 1`, [userId])
      return rows[0] ? toApplication(rows[0]) : null
    },
    async list(status: ApplicationStatus, cursor?: string) {
      const { rows } = await pool.query<ApplicationRow>(
        `${SELECT} WHERE a.status = $1 AND ($2::bigint IS NULL OR a.id < $2) ORDER BY a.id DESC LIMIT $3`,
        [status, cursor ?? null, PAGE + 1],
      )
      const items = rows.slice(0, PAGE).map(toApplication)
      return { items, nextCursor: rows.length > PAGE ? (items.at(-1)?.id ?? null) : null }
    },

    // Блокировка строки: из двух одновременных решений проходит одно.
    review(id: string, adminId: string, rejectReason: string | null): Promise<'done' | 'missing' | 'reviewed' | 'admin'> {
      return withTransaction(pool, async (client) => {
        const { rows } = await client.query<{ userId: string; shopName: string; status: ApplicationStatus; delivery: Delivery }>(
          `SELECT user_id AS "userId", shop_name AS "shopName", status, delivery
           FROM seller_applications WHERE id = $1 FOR UPDATE`,
          [id],
        )
        const application = rows[0]
        if (!application) return 'missing'
        if (application.status !== 'pending') return 'reviewed'
        const status = rejectReason === null ? 'approved' : 'rejected'
        // Заявитель мог стать админом, пока заявка ждала: такую можно только отклонить.
        if (status === 'approved') {
          const admin = await client.query("SELECT 1 FROM user_roles WHERE user_id = $1 AND role = 'admin'", [application.userId])
          if (admin.rowCount) return 'admin'
        }
        await client.query(
          'UPDATE seller_applications SET status = $2, reject_reason = $3, reviewed_by = $4, reviewed_at = now() WHERE id = $1',
          [id, status, rejectReason, adminId],
        )
        if (status === 'approved') {
          const shop = await client.query<{ id: string }>(
            `INSERT INTO shops (owner_id, name, slug, category_id, city, address, phone, description, logo)
             SELECT user_id, shop_name, $2, category_id, city, address, phone, description, logo
             FROM seller_applications WHERE id = $1 RETURNING id`,
            [id, shopSlug(application.shopName, id)],
          )
          const shopId = shop.rows[0]?.id
          const { self, pickup } = application.delivery
          if (self)
            await client.query("INSERT INTO delivery_options (shop_id, type, price, areas) VALUES ($1, 'delivery', $2, $3)", [
              shopId,
              self.price,
              self.areas,
            ])
          if (pickup) await client.query("INSERT INTO delivery_options (shop_id, type) VALUES ($1, 'pickup')", [shopId])
          await client.query("INSERT INTO user_roles (user_id, role) VALUES ($1, 'seller') ON CONFLICT DO NOTHING", [application.userId])
        }
        await addNotification(client, application.userId, `application.${status}`, {
          shopName: application.shopName,
          ...(rejectReason === null ? {} : { reason: rejectReason }),
        })
        await client.query(
          "INSERT INTO audit_log (actor_id, action, entity, entity_id, details) VALUES ($1, $2, 'seller_application', $3, $4)",
          [adminId, `application.${status}`, id, rejectReason === null ? {} : { reason: rejectReason }],
        )
        return 'done'
      })
    },

    // Только свой магазин: поиск по владельцу из сессии.
    async shopOf(userId: string): Promise<SellerShop | null> {
      const { rows } = await pool.query<
        Omit<SellerShop, 'logoUrl' | 'delivery' | 'subscriptionUntil'> & { logo: string | null; delivery: Delivery; until: Date | null }
      >(
        `SELECT s.name, s.slug, c.name AS category, s.city, s.address, s.phone, s.description, s.logo,
                json_build_object(
                  'self', (SELECT json_build_object('price', price, 'areas', areas) FROM delivery_options
                           WHERE shop_id = s.id AND type = 'delivery'),
                  'pickup', EXISTS (SELECT 1 FROM delivery_options WHERE shop_id = s.id AND type = 'pickup')
                ) AS delivery,
                ${subscriptionUntil('s.id')} AS until
         FROM shops s JOIN categories c ON c.id = s.category_id WHERE s.owner_id = $1`,
        [userId],
      )
      if (!rows[0]) return null
      const { logo, until, ...shop } = rows[0]
      return { ...shop, logoUrl: logoUrl(logo), subscriptionUntil: until?.toISOString() ?? null }
    },

    async listShops(cursor?: string) {
      const { rows } = await pool.query<Omit<AdminShop, 'subscriptionUntil'> & { until: Date | null }>(
        `SELECT s.id, s.name, s.slug, u.name AS "ownerName", u.phone AS "ownerPhone", s.status = 'blocked' AS blocked,
                (SELECT count(*)::int FROM reports c JOIN orders o ON o.id = c.order_id WHERE o.shop_id = s.id) AS complaints,
                (SELECT count(*)::int FROM products WHERE shop_id = s.id AND status <> 'deleted') AS products,
                ${subscriptionUntil('s.id')} AS until
         FROM shops s JOIN users u ON u.id = s.owner_id
         WHERE $1::bigint IS NULL OR s.id < $1 ORDER BY s.id DESC LIMIT $2`,
        [cursor ?? null, PAGE + 1],
      )
      const items = rows.slice(0, PAGE).map(({ until, ...shop }) => ({ ...shop, subscriptionUntil: until?.toISOString() ?? null }))
      return { items, nextCursor: rows.length > PAGE ? (items.at(-1)?.id ?? null) : null }
    },

    // Заблокированный магазин и его товары не видны покупателям.
    setBlocked(shopId: string, adminId: string, blocked: boolean): Promise<boolean> {
      return withTransaction(pool, async (client) => {
        const changed = await client.query('UPDATE shops SET status = $2 WHERE id = $1', [shopId, blocked ? 'blocked' : 'active'])
        if (!changed.rowCount) return false
        await client.query("INSERT INTO audit_log (actor_id, action, entity, entity_id, details) VALUES ($1, $2, 'shop', $3, '{}')", [
          adminId,
          blocked ? 'shop.blocked' : 'shop.unblocked',
          shopId,
        ])
        return true
      })
    },

    // days = 0 выключает подписку. Строка магазина блокируется, чтобы два нажатия не пересеклись.
    setSubscription(shopId: string, adminId: string, days: number): Promise<boolean> {
      return withTransaction(pool, async (client) => {
        if ((await client.query('SELECT 1 FROM shops WHERE id = $1 FOR UPDATE', [shopId])).rowCount !== 1) return false
        if (days === 0) {
          await client.query("UPDATE subscriptions SET status = 'cancelled' WHERE shop_id = $1 AND status = 'active'", [shopId])
        } else {
          await client.query(
            `INSERT INTO subscription_plans (name, price, period_days, active)
             SELECT $1, 0, 30, false WHERE NOT EXISTS (SELECT 1 FROM subscription_plans WHERE name = $1)`,
            [MANUAL_PLAN],
          )
          // Без условия на starts_at: продление, ждавшее на блокировке, начало транзакцию раньше
          // соседнего и по now() сочло бы его ещё не начавшимся. Оплаченный срок пропал бы.
          await client.query(
            `INSERT INTO subscriptions (shop_id, plan_id, status, starts_at, ends_at)
             SELECT $1, (SELECT min(id) FROM subscription_plans WHERE name = $2), 'active', now(),
                    COALESCE((SELECT max(ends_at) FROM subscriptions WHERE shop_id = $1 AND status = 'active' AND ends_at > now()), now())
                      + make_interval(days => $3)`,
            [shopId, MANUAL_PLAN, days],
          )
        }
        await client.query("INSERT INTO audit_log (actor_id, action, entity, entity_id, details) VALUES ($1, $2, 'shop', $3, $4)", [
          adminId,
          days === 0 ? 'subscription.cancelled' : 'subscription.granted',
          shopId,
          { days },
        ])
        return true
      })
    },
  }
}
export type SellersRepository = ReturnType<typeof createSellersRepository>
