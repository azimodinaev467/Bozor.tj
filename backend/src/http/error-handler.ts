import type { ApiError } from '@bozor/shared'
import type { ErrorRequestHandler, RequestHandler } from 'express'
import { MulterError } from 'multer'
import { ZodError } from 'zod'
import { AppError, NotFoundError, TooManyRequestsError, ValidationError } from '../errors/app-error'

// База не принимает нулевой символ и битую кодировку: это неверный запрос, а не поломка сервера.
const BAD_TEXT = new Set(['22021', '22P05'])
// Ошибки разбора формы с файлами: тело оборвано или составлено неверно.
const BAD_FORM = /^(Unexpected end of (form|multipart data)|Malformed |Multipart: )/

export const notFound: RequestHandler = () => {
  throw new NotFoundError()
}

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error
  if (error instanceof ZodError) return new ValidationError(error.issues.map(({ path, message }) => ({ path: path.join('.'), message })))
  if (error instanceof MulterError)
    return error.code === 'LIMIT_FILE_SIZE'
      ? new AppError(413, 'TOO_LARGE', 'Фото слишком большое. Выберите другое.')
      : new AppError(400, 'BAD_REQUEST', 'Неверный запрос')
  if (error instanceof Error && (BAD_FORM.test(error.message) || ('code' in error && BAD_TEXT.has(String(error.code)))))
    return new AppError(400, 'BAD_REQUEST', 'Неверный запрос')
  // Ошибки разбора тела запроса от express.json()
  const status = typeof error === 'object' && error !== null && 'status' in error ? Number(error.status) : 500
  if (status === 400) return new AppError(400, 'BAD_REQUEST', 'Неверный запрос')
  if (status === 413) return new AppError(413, 'TOO_LARGE', 'Слишком большой запрос')
  return new AppError(500, 'INTERNAL', 'Внутренняя ошибка сервера')
}

export const errorHandler: ErrorRequestHandler = (error: unknown, req, res, next) => {
  if (res.headersSent) return next(error)
  const appError = toAppError(error)
  if (appError instanceof TooManyRequestsError) res.setHeader('Retry-After', appError.retryAfter)
  if (appError.status >= 500) req.log.error({ err: error }, 'необработанная ошибка')
  const body: ApiError = { error: { code: appError.code, message: appError.message, details: appError.details } }
  res.status(appError.status).json(body)
}
