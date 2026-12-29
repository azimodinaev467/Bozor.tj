import { LOGO_MAX_BYTES, PHOTOS_MAX, VIDEO_MAX_BYTES } from '@bozor/shared'
import type { Request, RequestHandler } from 'express'
import { AppError } from '../../errors/app-error'
import type { RateLimiter } from '../../http/rate-limit'

// Самый большой законный запрос: все фото и одно видео, плюс поля формы.
export const UPLOAD_REQUEST_MAX = PHOTOS_MAX * LOGO_MAX_BYTES + VIDEO_MAX_BYTES + 1024 * 1024
export const UPLOAD_BYTES_PER_HOUR = 500 * 1024 * 1024

// Стоит перед приёмом файлов: пока права и лимит не проверены, на диск и в память ничего не пишется.
export function createUploadGate(limiter: RateLimiter) {
  return (allow?: (req: Request) => Promise<unknown>): RequestHandler =>
    async (req, _res, next) => {
      if (!req.is('multipart/form-data')) return next()
      const size = Number(req.get('content-length'))
      if (!size) throw new AppError(411, 'BAD_REQUEST', 'Неверный запрос')
      if (size > UPLOAD_REQUEST_MAX) throw new AppError(413, 'TOO_LARGE', 'Файлы слишком большие. Выберите меньше.')
      await allow?.(req)
      await limiter.consume(`upload-bytes:${req.user?.id}`, UPLOAD_BYTES_PER_HOUR, 60 * 60, size)
      next()
    }
}
export type UploadGate = ReturnType<typeof createUploadGate>
