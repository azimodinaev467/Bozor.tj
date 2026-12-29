import type { RequestHandler } from 'express'
import type pg from 'pg'
import { AppError } from '../../errors/app-error'
import type { MediaStorage } from './media'

// Вложения чатов и отзывов хранятся долго, поэтому у каждого есть свой предел. Жалоб он не касается.
export const FILES_PER_DAY = 50
export const BYTES_PER_USER = 1024 * 1024 * 1024

// Принять файлы и проверить, помещаются ли они в предел человека. Временные файлы удаляются после ответа.
export function receiveWithinQuota(pool: pg.Pool, media: MediaStorage): RequestHandler {
  async function check(userId: string, files: number, bytes: number) {
    if (!files) return
    const { rows } = await pool.query<{ today: number; stored: string }>(
      `SELECT count(*) FILTER (WHERE created_at > now() - interval '24 hours')::int AS today, coalesce(sum(size), 0) AS stored
       FROM attachments WHERE uploaded_by = $1 AND report_id IS NULL`,
      [userId],
    )
    const used = rows[0] as { today: number; stored: string }
    if (used.today + files > FILES_PER_DAY)
      throw new AppError(429, 'FILE_LIMIT', `Не больше ${FILES_PER_DAY} фото и видео за сутки. Напишите без них или попробуйте завтра.`)
    if (Number(used.stored) + bytes > BYTES_PER_USER)
      throw new AppError(429, 'FILE_LIMIT', 'Вы загрузили слишком много файлов. Напишите в поддержку без фото.')
  }
  return (req, res, next) => {
    void media.receive(req, res, (error?: unknown) => {
      if (error) return next(error)
      check(req.user?.id as string, media.count(req), media.bytes(req)).then(() => next(), next)
    })
  }
}
