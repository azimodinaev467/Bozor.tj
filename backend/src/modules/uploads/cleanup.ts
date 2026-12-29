import { mkdir, readdir, rename, rm, stat, utimes } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type pg from 'pg'
import type { Logger } from 'pino'
import type { Alerts } from '../alerts/alerts'

const HOUR = 60 * 60 * 1000
export const ORPHAN_AGE = 48 * HOUR
export const TRASH_AGE = 7 * 24 * HOUR
const TMP_AGE = 24 * HOUR
// Убираются только файлы с такими именами, как их создаёт сам сайт.
const OURS = /^[0-9a-f-]{36}\.(webp|mp4|mov|webm)$/

// Все файлы, на которые ссылается база. Вложения заказов, жалоб, отзывов и чатов — в attachments.
const REFERENCED = `
  SELECT object_key AS file FROM product_images UNION SELECT thumb_key FROM product_images
  UNION SELECT logo FROM shops WHERE logo IS NOT NULL
  UNION SELECT logo FROM seller_applications WHERE logo IS NOT NULL
  UNION SELECT avatar FROM users WHERE avatar IS NOT NULL
  UNION SELECT image FROM categories UNION SELECT image FROM banners
  UNION SELECT 'media/' || file FROM attachments`

const list = async (directory: string) =>
  (await readdir(directory, { withFileTypes: true }).catch(() => [])).filter((entry) => entry.isFile()).map((entry) => entry.name)

const ageOf = async (path: string) => Date.now() - (await stat(path)).mtimeMs

// Брошенные файлы (запись не состоялась) сначала уезжают в корзину и удаляются только через неделю.
export function createUploadCleanup(deps: { pool: pg.Pool; uploadDir: string; alerts: Alerts; logger: Logger }) {
  const { pool, uploadDir, alerts, logger } = deps
  const trash = join(uploadDir, 'trash')

  const stored = async (base: string) => [
    ...(await list(base)).filter((name) => OURS.test(name)),
    ...(await list(join(base, 'media'))).filter((name) => OURS.test(name)).map((name) => `media/${name}`),
  ]

  async function move(from: string, to: string) {
    await mkdir(dirname(to), { recursive: true })
    await rename(from, to)
  }

  return async function cleanup(): Promise<void> {
    const referenced = new Set((await pool.query<{ file: string }>(REFERENCED)).rows.map((row) => row.file))

    // Из корзины возвращается всё, на что снова есть ссылка; остальное старше недели удаляется.
    for (const file of await stored(trash)) {
      if (referenced.has(file)) await move(join(trash, file), join(uploadDir, file))
      else if ((await ageOf(join(trash, file))) > TRASH_AGE) await rm(join(trash, file), { force: true })
    }

    const files = await stored(uploadDir)
    const orphans: string[] = []
    for (const file of files) if (!referenced.has(file) && (await ageOf(join(uploadDir, file))) > ORPHAN_AGE) orphans.push(file)
    // Если «лишним» оказалась большая часть, вероятнее подключена не та база: ничего не трогаем.
    if (orphans.length > 20 && orphans.length > files.length / 2)
      return alerts.raise('cleanup', 'Уборка файлов остановлена: слишком много файлов без записей в базе. Проверьте базу.')
    for (const file of orphans) {
      await move(join(uploadDir, file), join(trash, file))
      const now = new Date()
      await utimes(join(trash, file), now, now)
    }
    if (orphans.length) logger.info({ count: orphans.length }, 'брошенные файлы перемещены в корзину')

    for (const name of await list(join(uploadDir, 'tmp'))) {
      const path = join(uploadDir, 'tmp', name)
      if ((await ageOf(path)) > TMP_AGE) await rm(path, { force: true })
    }
  }
}
