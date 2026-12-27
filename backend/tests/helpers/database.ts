import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const backend = fileURLToPath(new URL('../..', import.meta.url))
const bin = fileURLToPath(new URL('../../../node_modules/node-pg-migrate/bin/node-pg-migrate.js', import.meta.url))

function urlFor(database: string): string {
  if (!process.env.DATABASE_URL) throw new Error('Нужен DATABASE_URL')
  const url = new URL(process.env.DATABASE_URL)
  url.pathname = `/${database}`
  return url.toString()
}

// Отдельная база на каждый набор тестов: она стирается и создаётся заново.
export async function createTestDatabase(name: `bozor_test${string}`) {
  const client = new pg.Client({ connectionString: urlFor('postgres') })
  await client.connect()
  await client.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`)
  await client.query(`CREATE DATABASE ${name}`)
  await client.end()
  const url = urlFor(name)
  const migrate = (direction: 'up' | 'down') =>
    execFileSync(process.execPath, [bin, direction, '-m', 'migrations'], {
      cwd: backend,
      env: { ...process.env, DATABASE_URL: url },
      stdio: 'pipe',
    })
  return { url, migrate }
}
