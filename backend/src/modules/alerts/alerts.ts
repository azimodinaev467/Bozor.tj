import type { Redis } from 'ioredis'
import type pg from 'pg'
import type { Logger } from 'pino'

const DAY = 24 * 60 * 60

// Предупреждения всем администраторам: в колокольчик и push. Одно и то же — не чаще раза в сутки.
export function createAlerts(deps: { pool: pg.Pool; redis: Redis; logger: Logger }) {
  return {
    async raise(kind: string, text: string): Promise<void> {
      try {
        if (!(await deps.redis.set(`alert:${kind}`, '1', 'EX', DAY, 'NX'))) return
        deps.logger.warn({ kind }, text)
        await deps.pool.query(
          `INSERT INTO notifications (user_id, type, payload)
           SELECT user_id, 'admin.alert', $1 FROM user_roles WHERE role = 'admin'`,
          [{ shopName: '', reason: text }],
        )
      } catch (error) {
        // Предупреждение не должно ломать то действие, из-за которого оно появилось.
        deps.logger.error({ err: error, kind }, 'предупреждение не записано')
      }
    },
  }
}
export type Alerts = ReturnType<typeof createAlerts>
