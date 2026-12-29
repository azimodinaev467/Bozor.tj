import type pg from 'pg'

const ROW_LOCK = /FOR (NO KEY )?UPDATE/

// Два наложившихся запроса в худшем порядке: первый начал транзакцию раньше второго, а блокировку
// строки получил уже после него. Возвращает итоги в порядке [первый, второй].
export async function overlap<T>(pool: pg.Pool, run: (db: pg.Pool) => Promise<T>) {
  let reachedLock = () => {}
  let letThrough = () => {}
  const reached = new Promise<void>((resolve) => (reachedLock = resolve))
  const gate = new Promise<void>((resolve) => (letThrough = resolve))

  // Пул, чьи транзакции останавливаются перед блокировкой строки.
  const slow = {
    async connect() {
      const client = await pool.connect()
      return {
        async query(text: string, values?: unknown[]) {
          if (ROW_LOCK.test(text)) {
            reachedLock()
            await gate
          }
          return client.query(text, values)
        },
        release: (broken?: boolean) => client.release(broken),
      }
    },
  } as unknown as pg.Pool

  const first = Promise.allSettled([run(slow)])
  await Promise.race([
    reached,
    first.then(() => {
      throw new Error('Первый запрос закончился, не дойдя до блокировки строки')
    }),
  ])
  const [second] = await Promise.allSettled([run(pool)])
  letThrough()
  const [settled] = await first
  return [settled, second] as const
}
