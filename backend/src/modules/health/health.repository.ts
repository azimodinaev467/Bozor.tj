import type { Redis } from 'ioredis'
import type pg from 'pg'

export function createHealthRepository(pool: pg.Pool, redis: Redis) {
  return {
    pingDatabase: async () => {
      await pool.query('SELECT 1')
    },
    pingRedis: async () => {
      await redis.ping()
    },
  }
}
export type HealthRepository = ReturnType<typeof createHealthRepository>
