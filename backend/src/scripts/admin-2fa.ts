// Второй код администратора включается и выключается только на сервере.
//   npm run admin:2fa -w backend           включить (или заменить телефон)
//   npm run admin:2fa -w backend -- codes  новые запасные коды
//   npm run admin:2fa -w backend -- off    выключить
import { createInterface } from 'node:readline/promises'
import { phoneInputSchema } from '@bozor/shared'
import { pino } from 'pino'
import QRCode from 'qrcode'
import { loadEnv } from '../config/env'
import { createPool } from '../db/pool'
import { createSecondFactor, matchingStep, newSecret, totpUri } from '../modules/auth/totp'

const mode = process.argv[2] ?? 'on'
const env = loadEnv()
const pool = createPool(env.DATABASE_URL, pino({ level: 'silent' }))
const factor = createSecondFactor(pool, env.CODE_SECRET)
const terminal = createInterface({ input: process.stdin, output: process.stdout })

const journal = (action: string, userId: string) =>
  pool.query("INSERT INTO audit_log (action, entity, entity_id) VALUES ($1, 'user', $2)", [action, userId])

function show(codes: string[]) {
  console.log('\nЗапасные коды. Каждый действует один раз. Запишите на бумаге и храните отдельно от телефона:\n')
  for (const code of codes) console.log(`  ${code}`)
  console.log('\nБольше они не покажутся.')
}

try {
  const phone = phoneInputSchema.parse(await terminal.question('Телефон администратора (+992...): '))
  const found = await pool.query<{ id: string }>(
    "SELECT u.id FROM users u JOIN user_roles r ON r.user_id = u.id AND r.role = 'admin' WHERE u.phone = $1",
    [phone],
  )
  const userId = found.rows[0]?.id
  if (!userId) {
    console.log('Администратора с таким номером нет.')
  } else if (mode === 'off') {
    console.log((await factor.disable(userId)) ? 'Второй код выключен.' : 'Второй код и не был включён.')
    await journal('admin.totp_disabled_by_cli', userId)
  } else if (mode === 'codes') {
    const codes = await factor.newBackupCodes(userId)
    if (codes) {
      await journal('admin.backup_codes_by_cli', userId)
      show(codes)
    } else console.log('Сначала включите второй код.')
  } else {
    const secret = newSecret()
    console.log('\nОткройте приложение-аутентификатор (Google Authenticator, Aegis, 2FAS) и отсканируйте QR:\n')
    console.log(await QRCode.toString(totpUri(secret, phone), { type: 'terminal', small: true }))
    console.log(`Или добавьте вручную ключ: ${secret}\n`)
    // Пока код из приложения не проверен, ничего не меняется: доступ потерять нельзя.
    let confirmed = false
    for (let i = 0; i < 3 && !confirmed; i++)
      confirmed = matchingStep(secret, (await terminal.question('Код из приложения: ')).trim()) !== null
    if (!confirmed) console.log('Код не подошёл. Ничего не изменено.')
    else {
      show(await factor.enable(userId, secret))
      await journal('admin.totp_enabled_by_cli', userId)
      console.log('Готово. Теперь при входе нужен пароль и код из приложения. Войдите на сайте заново.')
    }
  }
} finally {
  terminal.close()
  await pool.end()
}
