export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message)
    this.name = new.target.name
  }
}

export class ValidationError extends AppError {
  constructor(details: unknown) {
    super(422, 'VALIDATION', 'Проверьте введённые данные', details)
  }
}
export class UnauthorizedError extends AppError {
  constructor() {
    super(401, 'UNAUTHORIZED', 'Нужно войти')
  }
}
export class ForbiddenError extends AppError {
  constructor() {
    super(403, 'FORBIDDEN', 'Нет доступа')
  }
}
export class NotFoundError extends AppError {
  constructor() {
    super(404, 'NOT_FOUND', 'Не найдено')
  }
}
export class TooManyRequestsError extends AppError {
  constructor(readonly retryAfter: number) {
    super(429, 'TOO_MANY_REQUESTS', 'Слишком много попыток. Повторите позже', { retryAfter })
  }
}
