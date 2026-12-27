import pg from 'pg'
import { loadEnv } from '../config/env'

const url = new URL(loadEnv().DATABASE_URL)
const name = url.pathname.slice(1)
if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`Недопустимое имя базы: ${name}`)
url.pathname = '/postgres'

const client = new pg.Client({ connectionString: url.toString() })
await client.connect()
try {
  const found = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name])
  if (found.rowCount) console.log(`База ${name} уже есть`)
  else {
    await client.query(`CREATE DATABASE "${name}"`)
    console.log(`База ${name} создана`)
  }
} finally {
  await client.end()
}
