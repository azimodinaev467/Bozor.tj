import type pg from 'pg'

// Журнал действий администратора пишется уже после ответа. Пока эта запись идёт, очищать таблицы нельзя:
// TRUNCATE и запись ждут друг друга, и PostgreSQL прерывает одно из них.
export async function databaseIdle(pool: pg.Pool): Promise<void> {
  const deadline = Date.now() + 5_000
  do await new Promise((resolve) => setTimeout(resolve, 10))
  while ((pool.idleCount < pool.totalCount || pool.waitingCount > 0) && Date.now() < deadline)
}
