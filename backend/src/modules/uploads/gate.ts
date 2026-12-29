import { LOGO_MAX_BYTES, PHOTOS_MAX, VIDEO_MAX_BYTES } from '@bozor/shared'
import type { Request, RequestHandler } from 'express'
import { AppError } from '../../errors/app-error'
import type { RateLimiter } from '../../http/rate-limit'
import type { Alerts } from '../alerts/alerts'

// Самый большой законный запрос: все фото и одно видео, плюс поля формы.
export const UPLOAD_REQUEST_MAX = PHOTOS_MAX * LOGO_MAX_BYTES + VIDEO_MAX_BYTES + 1024 * 1024
export const UPLOAD_BYTES_PER_HOUR = 500 * 1024 * 1024
export const UPLOAD_BYTES_PER_DAY = 1024 * 1024 * 1024
export const UPLOADS_PER_DAY = 200
// Форма из одного текста: её принимаем и на заполненном диске.
const TEXT_ONLY = 64 * 1024

export interface GateOptions {
  allow?: (req: Request) => Promise<unknown>
  // Доказательства по жалобе принимаются дольше всего: порог свободного места вчетверо ниже.
  essential?: boolean
}

// Стоит перед приёмом файлов: пока права, место и лимиты не проверены, на диск и в память ничего не пишется.
export function createUploadGate(deps: { limiter: RateLimiter; alerts: Alerts; free: () => Promise<number>; minFreeBytes: number }) {
  const { limiter, alerts, minFreeBytes } = deps
  return ({ allow, essential }: GateOptions = {}): RequestHandler =>
    async (req, _res, next) => {
      if (!req.is('multipart/form-data')) return next()
      const size = Number(req.get('content-length'))
      if (!size) throw new AppError(411, 'BAD_REQUEST', 'Неверный запрос')
      if (size > UPLOAD_REQUEST_MAX) throw new AppError(413, 'TOO_LARGE', 'Файлы слишком большие. Выберите меньше.')
      await allow?.(req)
      if (size > TEXT_ONLY) {
        const left = (await deps.free()) - size
        if (left < minFreeBytes * 2) await alerts.raise('disk', 'На сервере заканчивается место для фото и видео.')
        if (left < (essential ? minFreeBytes / 4 : minFreeBytes))
          throw new AppError(507, 'DISK_FULL', 'Сейчас нельзя добавить фото и видео. Напишите без них или попробуйте позже.')
        await limiter.consume(`upload-count:${req.user?.id}`, UPLOADS_PER_DAY, 24 * 60 * 60)
        await limiter.consume(`upload-day:${req.user?.id}`, UPLOAD_BYTES_PER_DAY, 24 * 60 * 60, size)
      }
      await limiter.consume(`upload-bytes:${req.user?.id}`, UPLOAD_BYTES_PER_HOUR, 60 * 60, size)
      next()
    }
}
export type UploadGate = ReturnType<typeof createUploadGate>
