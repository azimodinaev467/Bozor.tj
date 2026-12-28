import { CART_LIMIT, FAVORITES_LIMIT, QTY_MAX, type CartItem, type ProductCard } from '@bozor/shared'
import type pg from 'pg'
import { AppError, NotFoundError } from '../../errors/app-error'
import { CARD, FROM, THUMB, toCard, VISIBLE, type CardRow } from '../products/products.repository'

const outOfStock = () => new AppError(409, 'OUT_OF_STOCK', 'Больше нет в наличии')

const ownProduct = () => new AppError(403, 'OWN_PRODUCT', 'Нельзя покупать товары своего магазина')

// Корзина и избранное: всегда только записи самого пользователя.
export function createSavedRepository(pool: pg.Pool) {
  // Добавить можно только то, что видно покупателю.
  async function visible(productId: string) {
    const { rows } = await pool.query<{ stock: number | null; ownerId: string }>(
      `SELECT p.stock, s.owner_id AS "ownerId" ${FROM} WHERE p.id = $1 AND ${VISIBLE}`,
      [productId],
    )
    if (!rows[0]) throw new NotFoundError()
    return { max: Math.min(rows[0].stock ?? QTY_MAX, QTY_MAX), ownerId: rows[0].ownerId }
  }

  // В корзину — только чужой товар: у своего магазина покупать нельзя.
  async function buyableStock(userId: string, productId: string): Promise<number> {
    const { max, ownerId } = await visible(productId)
    if (ownerId === userId) throw ownProduct()
    return max
  }

  async function assertRoom(table: 'cart_items' | 'favorites', userId: string, productId: string, limit: number) {
    const { rows } = await pool.query<{ full: boolean }>(
      `SELECT count(*) >= $3 AND NOT bool_or(product_id = $2) AS full FROM ${table} WHERE user_id = $1`,
      [userId, productId, limit],
    )
    if (rows[0]?.full) throw new AppError(409, 'LIMIT', 'Список заполнен. Удалите что-нибудь и повторите')
  }

  // Количество меняется одним запросом, поэтому одновременные нажатия не обходят остаток.
  async function write(userId: string, productId: string, qty: number, update: string, max: number) {
    await assertRoom('cart_items', userId, productId, CART_LIMIT)
    const { rowCount } = await pool.query(
      `INSERT INTO cart_items (user_id, product_id, qty) VALUES ($1, $2, $3)
       ON CONFLICT (user_id, product_id) DO UPDATE SET qty = ${update} WHERE ${update} <= $4`,
      [userId, productId, qty, max],
    )
    if (!rowCount) throw outOfStock()
  }

  return {
    async cart(userId: string): Promise<CartItem[]> {
      const { rows } = await pool.query<CardRow & { qty: number; stock: number | null }>(
        `SELECT ${CARD}, ${THUMB}, p.stock, x.qty ${FROM} JOIN cart_items x ON x.product_id = p.id
         WHERE x.user_id = $1 AND s.owner_id <> x.user_id AND ${VISIBLE} ORDER BY x.created_at DESC, p.id DESC`,
        [userId],
      )
      return rows.map(({ qty, stock, ...row }) => ({ ...toCard(row), qty, stock }))
    },

    async addToCart(userId: string, productId: string) {
      const max = await buyableStock(userId, productId)
      if (max < 1) throw outOfStock()
      await write(userId, productId, 1, 'cart_items.qty + 1', max)
    },

    async setQty(userId: string, productId: string, qty: number) {
      const max = await buyableStock(userId, productId)
      if (qty > max) throw outOfStock()
      await write(userId, productId, qty, 'EXCLUDED.qty', max)
    },

    async removeFromCart(userId: string, productId: string) {
      await pool.query('DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2', [userId, productId])
    },

    async favorites(userId: string): Promise<ProductCard[]> {
      const { rows } = await pool.query<CardRow>(
        `SELECT ${CARD}, ${THUMB} ${FROM} JOIN favorites f ON f.product_id = p.id
         WHERE f.user_id = $1 AND ${VISIBLE} ORDER BY f.created_at DESC, p.id DESC LIMIT ${FAVORITES_LIMIT}`,
        [userId],
      )
      return rows.map(toCard)
    },

    async addFavorite(userId: string, productId: string) {
      await visible(productId)
      await assertRoom('favorites', userId, productId, FAVORITES_LIMIT)
      await pool.query('INSERT INTO favorites (user_id, product_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [userId, productId])
    },

    async removeFavorite(userId: string, productId: string) {
      await pool.query('DELETE FROM favorites WHERE user_id = $1 AND product_id = $2', [userId, productId])
    },
  }
}
export type SavedRepository = ReturnType<typeof createSavedRepository>
