import type { Request } from 'express'
import type { z } from 'zod'
import { AppError } from '../../errors/app-error'

// Форма с файлами: остальные поля приходят одной JSON-строкой data.
export function readData<T extends z.ZodType>(req: Request, schema: T): z.output<T> {
  const body = req.body as { data?: unknown } | undefined
  let data: unknown
  try {
    data = JSON.parse(String(body?.data))
  } catch {
    throw new AppError(400, 'BAD_REQUEST', 'Неверный запрос')
  }
  return schema.parse(data)
}
