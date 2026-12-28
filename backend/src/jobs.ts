import type { Logger } from 'pino'

// Повторяющаяся задача без наложения запусков: ошибка не останавливает следующие.
export function every(ms: number, name: string, job: () => Promise<void>, logger: Logger): () => void {
  let running = false
  const timer = setInterval(() => {
    if (running) return
    running = true
    void job()
      .catch((error: unknown) => logger.error({ err: error }, `задача «${name}» не выполнена`))
      .finally(() => (running = false))
  }, ms)
  return () => clearInterval(timer)
}
