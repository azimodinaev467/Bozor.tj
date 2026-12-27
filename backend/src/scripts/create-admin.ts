// Первый администратор создаётся только этой командой на сервере.
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { nameSchema, passwordSchema, phoneInputSchema } from '@bozor/shared'
import { hash } from '@node-rs/argon2'
import { pino } from 'pino'
import { loadEnv } from '../config/env'
import { createPool, withTransaction } from '../db/pool'

let muted = false
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!muted) process.stdout.write(chunk)
    done()
  },
})
const terminal = createInterface({ input: process.stdin, output, terminal: true })

const phone = phoneInputSchema.parse(await terminal.question('Телефон (+992...): '))
const pool = createPool(loadEnv().DATABASE_URL, pino({ level: 'silent' }))
try {
  const found = await pool.query<{ id: string }>('SELECT id FROM users WHERE phone = $1', [phone])
  let userId = found.rows[0]?.id
  let passwordHash = ''
  let name = ''
  if (!userId) {
    name = nameSchema.parse(await terminal.question('Имя: '))
    process.stdout.write('Пароль (не показывается): ')
    muted = true
    passwordHash = await hash(passwordSchema.parse(await terminal.question('')))
    muted = false
    process.stdout.write('\n')
  }
  await withTransaction(pool, async (client) => {
    if (!userId) {
      const created = await client.query<{ id: string }>(
        'INSERT INTO users (name, phone, password_hash) VALUES ($1, $2, $3) RETURNING id',
        [name, phone, passwordHash],
      )
      userId = created.rows[0]?.id
    }
    await client.query("INSERT INTO user_roles (user_id, role) VALUES ($1, 'buyer'), ($1, 'admin') ON CONFLICT DO NOTHING", [userId])
    await client.query("INSERT INTO audit_log (action, entity, entity_id) VALUES ('admin.granted_by_cli', 'user', $1)", [userId])
  })
  console.log(found.rows[0] ? 'Роль admin добавлена существующему пользователю' : 'Администратор создан')
} finally {
  terminal.close()
  await pool.end()
}
