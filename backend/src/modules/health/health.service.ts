import type { Health } from '@bozor/shared'
import type { HealthRepository } from './health.repository'

const TIMEOUT_MS = 2_000

async function probe(ping: () => Promise<void>): Promise<'up' | 'down'> {
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS)
  })
  try {
    await Promise.race([ping(), timeout])
    return 'up'
  } catch {
    return 'down'
  } finally {
    clearTimeout(timer)
  }
}

export async function getHealth(repository: HealthRepository): Promise<Health> {
  const [database, redis] = await Promise.all([probe(repository.pingDatabase), probe(repository.pingRedis)])
  return { status: database === 'up' && redis === 'up' ? 'ok' : 'degraded', checks: { database, redis } }
}
