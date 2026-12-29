import type pg from 'pg'
import { pino } from 'pino'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createPool, withTransaction } from '../src/db/pool'
import { createTestDatabase } from './helpers/database'

let pool: pg.Pool

beforeAll(async () => {
  const database = await createTestDatabase('bozor_test')
  database.migrate('up')
  database.migrate('down')
  database.migrate('up')
  pool = createPool(database.url, pino({ level: 'silent' }))
})
afterAll(async () => {
  await pool?.end()
})

const addUser = (phone: string) =>
  pool.query("INSERT INTO users (name, phone, password_hash) VALUES ('Тест', $1, 'x') RETURNING id", [phone])

describe('схема базы', () => {
  it('создаёт все таблицы и 6 категорий', async () => {
    const tables = await pool.query(
      "SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public' AND table_name <> 'pgmigrations'",
    )
    expect(tables.rows[0].n).toBe(36)
    const categories = await pool.query('SELECT count(*)::int AS n FROM categories')
    expect(categories.rows[0].n).toBe(6)
  })

  it('не принимает неверный и повторный телефон', async () => {
    await expect(addUser('900000000')).rejects.toMatchObject({ code: '23514' })
    await addUser('992900000001')
    await expect(addUser('992900000001')).rejects.toMatchObject({ code: '23505' })
  })

  it('не принимает повторное событие оплаты', async () => {
    const insert = () => pool.query("INSERT INTO payment_events (provider, event_id, payload) VALUES ('test', 'e1', '{}')")
    await insert()
    await expect(insert()).rejects.toMatchObject({ code: '23505' })
  })

  it('не даёт остатку уйти в минус', async () => {
    const user = await addUser('992900000002')
    const shop = await pool.query(
      "INSERT INTO shops (owner_id, name, slug, category_id, city, address, phone, description) VALUES ($1, 'Магазин', 'm', 1, 'Душанбе', 'ул. 1', '992900000002', 'о') RETURNING id",
      [user.rows[0].id],
    )
    const product = await pool.query(
      "INSERT INTO products (shop_id, category_id, title, description, price, stock) VALUES ($1, 1, 'Мёд', 'о', 89, 1) RETURNING id",
      [shop.rows[0].id],
    )
    await expect(pool.query('UPDATE products SET stock = stock - 2 WHERE id = $1', [product.rows[0].id])).rejects.toMatchObject({
      code: '23514',
    })
  })

  it('транзакция откатывается при ошибке и освобождает соединение', async () => {
    await expect(
      withTransaction(pool, async (client) => {
        await client.query("INSERT INTO users (name, phone, password_hash) VALUES ('Тест', '992900000003', 'x')")
        throw new Error('сбой')
      }),
    ).rejects.toThrow('сбой')
    const found = await pool.query("SELECT 1 FROM users WHERE phone = '992900000003'")
    expect(found.rowCount).toBe(0)
    expect(pool.idleCount).toBe(pool.totalCount)
  })
})
