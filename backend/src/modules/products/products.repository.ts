import {
  PAGE_SIZE,
  type Delivery,
  type Product,
  type ProductCard,
  type ProductQuery,
  type PublicShop,
  type SellerProduct,
} from '@bozor/shared'
import type pg from 'pg'
import { withTransaction } from '../../db/pool'
import { subscriptionUntil } from '../sellers/sellers.repository'
import { imageUrl, logoUrl } from '../uploads/images'

// Покупателю виден только живой товар работающего магазина с действующей подпиской.
export const VISIBLE = `p.status = 'active' AND s.status = 'active' AND u.blocked_at IS NULL AND ${subscriptionUntil('s.id')} IS NOT NULL`
export const FROM = `FROM products p
  JOIN shops s ON s.id = p.shop_id
  JOIN users u ON u.id = s.owner_id
  JOIN categories c ON c.id = p.category_id`
const SALES = `(SELECT COALESCE(sum(i.qty), 0) FROM order_items i JOIN orders o ON o.id = i.order_id
  WHERE i.product_id = p.id AND o.status IN ('paid', 'processing', 'shipped', 'delivered'))`
export const THUMB = `(SELECT thumb_key FROM product_images WHERE product_id = p.id ORDER BY sort LIMIT 1) AS thumb`
export const CARD = `p.id, p.title, p.price, p.old_price AS "oldPrice", s.name AS "shopName", p.stock IS DISTINCT FROM 0 AS "inStock"`
// Средняя оценка по отзывам, которые видят покупатели.
const RATING = `(SELECT json_build_object('average', round(avg(rating), 1), 'count', count(*))
  FROM reviews WHERE product_id = p.id AND hidden_at IS NULL)`
const DELIVERY = `json_build_object(
  'self', (SELECT json_build_object('price', price, 'areas', areas) FROM delivery_options WHERE shop_id = s.id AND type = 'delivery'),
  'pickup', EXISTS (SELECT 1 FROM delivery_options WHERE shop_id = s.id AND type = 'pickup'))`

export interface CardRow {
  id: string
  title: string
  price: string
  oldPrice: string | null
  shopName: string
  inStock: boolean
  thumb: string | null
}

export const toCard = ({ price, oldPrice, thumb, ...row }: CardRow): ProductCard => ({
  ...row,
  price: Number(price),
  oldPrice: oldPrice === null ? null : Number(oldPrice),
  image: thumb ? imageUrl(thumb) : null,
})

// % и _ из поиска ищутся как обычные знаки.
const like = (value: string) => `%${value.replace(/[\\%_]/g, '\\$&')}%`

export interface ProductData {
  title: string
  description: string
  categoryId: string
  price: string
  discount: number
  stock: number | null
}
export interface Photo {
  file: string
  thumb: string
}

// Итоговая цена считается в базе в NUMERIC, без ошибок округления.
const FINAL = (price: string, discount: string) => `round(${price}::numeric * (100 - ${discount}::int) / 100, 2)`
const OLD = (price: string, discount: string) => `CASE WHEN ${discount}::int > 0 THEN ${price}::numeric END`

export function createProductsRepository(pool: pg.Pool) {
  async function insertPhotos(client: pg.PoolClient, productId: string, photos: Photo[]) {
    for (const [sort, photo] of photos.entries())
      await client.query('INSERT INTO product_images (product_id, object_key, thumb_key, sort) VALUES ($1, $2, $3, $4)', [
        productId,
        photo.file,
        photo.thumb,
        sort,
      ])
  }

  // Свои товары: владелец магазина берётся из сессии и стоит в каждом запросе.
  async function sellerProducts(userId: string, id: string | null, cursor: string | null) {
    const { rows } = await pool.query<{
      id: string
      title: string
      description: string
      categoryId: string
      categoryName: string
      price: string
      oldPrice: string | null
      stock: number | null
      photos: string[]
    }>(
      `SELECT p.id, p.title, p.description, p.category_id AS "categoryId", c.name AS "categoryName",
              p.price, p.old_price AS "oldPrice", p.stock,
              ARRAY(SELECT thumb_key FROM product_images WHERE product_id = p.id ORDER BY sort) AS photos
       ${FROM}
       WHERE s.owner_id = $1 AND p.status <> 'deleted'
         AND ($2::bigint IS NULL OR p.id = $2) AND ($3::bigint IS NULL OR p.id < $3)
       ORDER BY p.id DESC LIMIT $4`,
      [userId, id, cursor, PAGE_SIZE + 1],
    )
    return rows.map(({ price, oldPrice, photos, ...row }): SellerProduct => {
      const finalPrice = Number(price)
      const base = oldPrice === null ? finalPrice : Number(oldPrice)
      return { ...row, price: base, finalPrice, discount: Math.round((1 - finalPrice / base) * 100), photos: photos.map(imageUrl) }
    })
  }

  return {
    async list(query: ProductQuery) {
      const values: unknown[] = []
      const where = [VISIBLE]
      const param = (value: unknown) => `$${values.push(value)}`
      if (query.category) where.push(`c.slug = ${param(query.category)}`)
      if (query.shop) where.push(`s.slug = ${param(query.shop)}`)
      if (query.q) {
        const pattern = param(like(query.q))
        where.push(`(p.title ILIKE ${pattern} OR p.description ILIKE ${pattern})`)
      }
      if (query.min !== undefined) where.push(`p.price >= ${param(query.min)}`)
      if (query.max !== undefined) where.push(`p.price <= ${param(query.max)}`)
      if (query.tab === 'sale') where.push('p.old_price IS NOT NULL')
      if (query.tab === 'new') where.push("p.created_at > now() - interval '30 days'")
      if (query.tab === 'hits') where.push(`${SALES} > 0`)

      const order =
        query.sort === 'cheap'
          ? 'p.price, p.id DESC'
          : query.sort === 'expensive'
            ? 'p.price DESC, p.id DESC'
            : query.tab === 'hits' && !query.sort
              ? `${SALES} DESC, p.id DESC`
              : 'p.created_at DESC, p.id DESC'
      const condition = where.join(' AND ')
      const count = await pool.query<{ total: number }>(`SELECT count(*)::int AS total ${FROM} WHERE ${condition}`, values)
      const total = count.rows[0]?.total ?? 0
      const { rows } = await pool.query<CardRow>(
        `SELECT ${CARD}, ${THUMB}
         ${FROM} WHERE ${condition} ORDER BY ${order}
         LIMIT ${param(PAGE_SIZE)} OFFSET ${param((query.page - 1) * PAGE_SIZE)}`,
        values,
      )
      return { items: rows.map(toCard), total, page: query.page, pages: Math.ceil(total / PAGE_SIZE) }
    },

    // Только то, что видит покупатель. 50 000 адресов — предел одного файла sitemap.
    async sitemap() {
      const products = await pool.query<{ id: string; title: string; updatedAt: Date }>(
        `SELECT p.id, p.title, p.updated_at AS "updatedAt" ${FROM} WHERE ${VISIBLE} ORDER BY p.id DESC LIMIT 45000`,
      )
      const shops = await pool.query<{ slug: string }>(
        `SELECT s.slug FROM shops s JOIN users u ON u.id = s.owner_id
         WHERE s.status = 'active' AND u.blocked_at IS NULL AND ${subscriptionUntil('s.id')} IS NOT NULL ORDER BY s.id DESC LIMIT 4000`,
      )
      return { products: products.rows.map((row) => ({ ...row, updatedAt: row.updatedAt.toISOString() })), shops: shops.rows }
    },

    async find(id: string): Promise<Product | null> {
      const { rows } = await pool.query<
        CardRow & {
          description: string
          stock: number | null
          categoryName: string
          categorySlug: string
          shopSlug: string
          photos: string[]
          delivery: Delivery
          rating: Product['rating']
        }
      >(
        `SELECT ${CARD}, NULL AS thumb, p.description, p.stock, c.name AS "categoryName", c.slug AS "categorySlug",
                s.slug AS "shopSlug", ${DELIVERY} AS delivery,
                ARRAY(SELECT object_key FROM product_images WHERE product_id = p.id ORDER BY sort) AS photos, ${RATING} AS rating
         ${FROM} WHERE p.id = $1 AND ${VISIBLE}`,
        [id],
      )
      const row = rows[0]
      if (!row) return null
      const { description, stock, categoryName, categorySlug, shopSlug, photos, delivery, rating, ...card } = row
      const urls = photos.map(imageUrl)
      return {
        ...toCard(card),
        image: urls[0] ?? null,
        description,
        stock,
        categoryName,
        categorySlug,
        shopSlug,
        delivery,
        rating,
        photos: urls,
      }
    },

    async findShop(slug: string): Promise<PublicShop | null> {
      const { rows } = await pool.query<Omit<PublicShop, 'logoUrl'> & { logo: string | null }>(
        `SELECT s.name, s.slug, c.name AS category, s.city, s.address, s.description, s.logo, ${DELIVERY} AS delivery
         FROM shops s JOIN users u ON u.id = s.owner_id JOIN categories c ON c.id = s.category_id
         WHERE s.slug = $1 AND s.status = 'active' AND u.blocked_at IS NULL`,
        [slug],
      )
      if (!rows[0]) return null
      const { logo, ...shop } = rows[0]
      return { ...shop, logoUrl: logoUrl(logo) }
    },

    async shopForPublishing(userId: string) {
      const { rows } = await pool.query<{ id: string; subscribed: boolean }>(
        `SELECT s.id, ${subscriptionUntil('s.id')} IS NOT NULL AS subscribed FROM shops s WHERE s.owner_id = $1 AND s.status = 'active'`,
        [userId],
      )
      return rows[0]
    },

    async listOwn(userId: string, cursor?: string) {
      const rows = await sellerProducts(userId, null, cursor ?? null)
      const items = rows.slice(0, PAGE_SIZE)
      return { items, nextCursor: rows.length > PAGE_SIZE ? (items.at(-1)?.id ?? null) : null }
    },
    async findOwn(userId: string, id: string): Promise<SellerProduct | null> {
      return (await sellerProducts(userId, id, null))[0] ?? null
    },

    create(shopId: string, data: ProductData, photos: Photo[]): Promise<string> {
      return withTransaction(pool, async (client) => {
        const { rows } = await client.query<{ id: string }>(
          `INSERT INTO products (shop_id, category_id, title, description, price, old_price, stock)
           VALUES ($1, $2, $3, $4, ${FINAL('$5', '$6')}, ${OLD('$5', '$6')}, $7) RETURNING id`,
          [shopId, data.categoryId, data.title, data.description, data.price, data.discount, data.stock],
        )
        const id = (rows[0] as { id: string }).id
        await insertPhotos(client, id, photos)
        return id
      })
    },

    // Возвращает файлы заменённых фото; null — товара нет или он чужой.
    update(userId: string, id: string, data: ProductData, photos: Photo[]): Promise<string[] | null> {
      return withTransaction(pool, async (client) => {
        const updated = await client.query(
          `UPDATE products p SET category_id = $3, title = $4, description = $5,
             price = ${FINAL('$6', '$7')}, old_price = ${OLD('$6', '$7')}, stock = $8, updated_at = now()
           FROM shops s WHERE p.id = $1 AND s.id = p.shop_id AND s.owner_id = $2 AND p.status <> 'deleted'`,
          [id, userId, data.categoryId, data.title, data.description, data.price, data.discount, data.stock],
        )
        if (updated.rowCount !== 1) return null
        if (!photos.length) return []
        const old = await client.query<{ object_key: string; thumb_key: string }>(
          'DELETE FROM product_images WHERE product_id = $1 RETURNING object_key, thumb_key',
          [id],
        )
        await insertPhotos(client, id, photos)
        return old.rows.flatMap((row) => [row.object_key, row.thumb_key])
      })
    },

    // Мягкое удаление: товар может быть в старых заказах.
    async remove(userId: string, id: string): Promise<boolean> {
      const result = await pool.query(
        `UPDATE products p SET status = 'deleted', updated_at = now()
         FROM shops s WHERE p.id = $1 AND s.id = p.shop_id AND s.owner_id = $2 AND p.status <> 'deleted'`,
        [id, userId],
      )
      return result.rowCount === 1
    },
  }
}
export type ProductsRepository = ReturnType<typeof createProductsRepository>
