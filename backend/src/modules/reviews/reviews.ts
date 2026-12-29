import type { AdminReview, Review, ReviewInput } from '@bozor/shared'
import type { Request } from 'express'
import type pg from 'pg'
import { withTransaction } from '../../db/pool'
import { AppError, NotFoundError } from '../../errors/app-error'
import type { RateLimiter } from '../../http/rate-limit'
import type { OrdersRepository } from '../orders/orders.repository'
import { FROM, VISIBLE } from '../products/products.repository'
import { attachmentsSql, toMedia, type MediaStorage, type SavedMedia } from '../uploads/media'

const PAGE = 10

// Оценка только настоящая: по полученному заказу, по одной на товар в заказе.
export function createReviewsService(deps: { pool: pg.Pool; orders: OrdersRepository; media: MediaStorage; limiter: RateLimiter }) {
  const { pool, media } = deps

  type Row = Omit<Review, 'createdAt' | 'files'> & { createdAt: Date; files: SavedMedia[] | null }
  const toReview = <T extends Row>(row: T) => ({ ...row, createdAt: row.createdAt.toISOString(), files: toMedia(row.files) })
  const page = <T extends { id: string }>(rows: T[], size: number) => ({
    items: rows.slice(0, size),
    nextCursor: rows.length > size ? (rows[size - 1]?.id ?? null) : null,
  })
  // Только имя без фамилии.
  const COLUMNS = `r.id, r.rating, r.body, split_part(u.name, ' ', 1) AS author, r.created_at AS "createdAt",
                   ${attachmentsSql('review_id', 'r.id')} AS files`

  // Отзыв только на товар из своего заказа. Проверяется до приёма файлов и при сохранении.
  async function ownItem(userId: string, orderId: string, itemId: string) {
    const order = await deps.orders.ofBuyer(userId, orderId)
    if (!order?.items.some((item) => item.id === itemId)) throw new NotFoundError()
    return order
  }

  return {
    canAttach: ownItem,

    async create(userId: string, orderId: string, itemId: string, input: ReviewInput, req: Request): Promise<void> {
      await deps.limiter.consume(`review:${userId}`, 30, 60 * 60)
      const order = await ownItem(userId, orderId, itemId)
      const files = await media.save(req)
      try {
        await withTransaction(pool, async (client) => {
          const allowed = await client.query(
            `SELECT 1 FROM orders o WHERE o.id = $1 AND o.status = 'delivered' AND NOT EXISTS
               (SELECT 1 FROM reports c WHERE c.order_id = o.id AND c.kind = 'not_received' AND c.status <> 'rejected')`,
            [order.id],
          )
          if (!allowed.rowCount) throw new AppError(409, 'WRONG_STATE', 'Отзыв можно оставить только после получения заказа')
          const review = await client.query<{ id: string }>(
            `INSERT INTO reviews (order_item_id, product_id, user_id, rating, body)
             SELECT i.id, i.product_id, $2, $3, $4 FROM order_items i WHERE i.id = $1
             ON CONFLICT (order_item_id) DO NOTHING RETURNING id`,
            [itemId, userId, input.rating, input.body],
          )
          const reviewId = review.rows[0]?.id
          if (!reviewId) throw new AppError(409, 'WRONG_STATE', 'Отзыв на этот товар уже оставлен')
          for (const file of files)
            await client.query('INSERT INTO attachments (review_id, file, kind, size, uploaded_by) VALUES ($1, $2, $3, $4, $5)', [
              reviewId,
              file.file,
              file.kind,
              file.size,
              userId,
            ])
        })
      } catch (error) {
        await media.remove(files)
        throw error
      }
    },

    // Отзывы видимого покупателям товара, скрытые администратором не показываются.
    async ofProduct(productId: string, cursor?: string): Promise<{ items: Review[]; nextCursor: string | null }> {
      const product = await pool.query(`SELECT 1 ${FROM} WHERE p.id = $1 AND ${VISIBLE}`, [productId])
      if (!product.rowCount) throw new NotFoundError()
      const { rows } = await pool.query<Row>(
        `SELECT ${COLUMNS} FROM reviews r JOIN users u ON u.id = r.user_id
         WHERE r.product_id = $1 AND r.hidden_at IS NULL AND ($2::bigint IS NULL OR r.id < $2) ORDER BY r.id DESC LIMIT $3`,
        [productId, cursor ?? null, PAGE + 1],
      )
      return page(rows.map(toReview), PAGE)
    },

    async all(cursor?: string): Promise<{ items: AdminReview[]; nextCursor: string | null }> {
      const { rows } = await pool.query<Row & Pick<AdminReview, 'phone' | 'productId' | 'productTitle' | 'shopName' | 'hidden'>>(
        `SELECT ${COLUMNS}, u.phone, p.id AS "productId", p.title AS "productTitle", s.name AS "shopName",
                r.hidden_at IS NOT NULL AS hidden
         FROM reviews r JOIN users u ON u.id = r.user_id JOIN products p ON p.id = r.product_id JOIN shops s ON s.id = p.shop_id
         WHERE $1::bigint IS NULL OR r.id < $1 ORDER BY r.id DESC LIMIT $2`,
        [cursor ?? null, PAGE + 1],
      )
      return page(rows.map(toReview), PAGE)
    },

    async setHidden(adminId: string, reviewId: string, hidden: boolean): Promise<void> {
      await withTransaction(pool, async (client) => {
        const changed = await client.query(
          'UPDATE reviews SET hidden_at = CASE WHEN $2 THEN now() END, hidden_by = CASE WHEN $2 THEN $3::bigint END WHERE id = $1',
          [reviewId, hidden, adminId],
        )
        if (!changed.rowCount) throw new NotFoundError()
        await client.query("INSERT INTO audit_log (actor_id, action, entity, entity_id) VALUES ($1, $2, 'review', $3)", [
          adminId,
          hidden ? 'review.hidden' : 'review.shown',
          reviewId,
        ])
      })
    },
  }
}
export type ReviewsService = ReturnType<typeof createReviewsService>
