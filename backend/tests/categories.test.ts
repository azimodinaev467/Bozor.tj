import type pg from 'pg'
import { pino } from 'pino'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createPool } from '../src/db/pool'
import { createTestDatabase } from './helpers/database'

let pool: pg.Pool
let migrate: (direction: 'up' | 'down') => void

beforeAll(async () => {
  const database = await createTestDatabase('bozor_test_categories')
  migrate = database.migrate
  migrate('up')
  pool = createPool(database.url, pino({ level: 'silent' }))
})
afterAll(async () => {
  await pool?.end()
})

const slugs = async () => (await pool.query<{ slug: string }>('SELECT slug FROM categories ORDER BY sort')).rows.map((row) => row.slug)

describe('удаление категорий', () => {
  it('услуг, развлечений и цветов больше нет', async () => {
    expect(await slugs()).toEqual(['produkty', 'odezhda', 'tehnika', 'sport', 'eda', 'dom'])
  })

  it('категория с магазином не удаляется молча', async () => {
    migrate('down') // второй код
    migrate('down') // лимит файлов
    migrate('down') // адрес оформления
    migrate('down') // знакомые устройства
    migrate('down') // чаты
    migrate('down') // вложения и решения по жалобам
    migrate('down') // отзывы своего магазина
    migrate('down') // заказы и push
    migrate('down') // фото профиля
    migrate('down') // категории возвращаются
    const user = await pool.query("INSERT INTO users (name, phone, password_hash) VALUES ('Тест', '992900000001', 'x') RETURNING id")
    await pool.query(
      `INSERT INTO shops (owner_id, name, slug, category_id, city, address, phone, description)
       SELECT $1, 'Букет', 'buket', id, 'Душанбе', 'ул. 1', '992900000001', 'о' FROM categories WHERE slug = 'cvety'`,
      [user.rows[0].id],
    )
    expect(() => migrate('up')).toThrow()
    expect(await slugs()).toContain('cvety')
  })
})
