import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import type pg from 'pg'

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const STEP_MS = 30_000
export const BACKUP_CODES = 10

export function base32(bytes: Buffer): string {
  let bits = ''
  for (const byte of bytes) bits += byte.toString(2).padStart(8, '0')
  return (bits.match(/.{1,5}/g) ?? []).map((chunk) => ALPHABET[parseInt(chunk.padEnd(5, '0'), 2)]).join('')
}

function fromBase32(text: string): Buffer {
  const bits = [...text].map((char) => ALPHABET.indexOf(char).toString(2).padStart(5, '0')).join('')
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)))
}

export const stepAt = (time: number) => Math.floor(time / STEP_MS)

// RFC 6238, как у Google Authenticator: SHA-1, 30 секунд, 6 цифр.
export function totpCode(secret: string, step: number): string {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(step))
  const mac = createHmac('sha1', fromBase32(secret)).update(counter).digest()
  const offset = (mac[mac.length - 1] as number) & 0x0f
  return String((mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}

export const newSecret = () => base32(randomBytes(20))

export const totpUri = (secret: string, phone: string) =>
  `otpauth://totp/Bozor.tj:%2B${phone}?secret=${secret}&issuer=Bozor.tj&algorithm=SHA1&digits=6&period=30`

// Соседние шаги: часы телефона и сервера могут расходиться.
export function matchingStep(secret: string, code: string, time = Date.now()): number | null {
  const current = stepAt(time)
  for (const step of [current - 1, current, current + 1]) {
    const expected = Buffer.from(totpCode(secret, step))
    if (code.length === expected.length && timingSafeEqual(expected, Buffer.from(code))) return step
  }
  return null
}

const normalizeBackup = (code: string) => code.toUpperCase().replace(/[^A-Z2-7]/g, '')

export function createSecondFactor(pool: pg.Pool, secretKey: string) {
  const key = createHash('sha256').update(`totp:${secretKey}`).digest()
  const hashBackup = (code: string) => createHmac('sha256', key).update(normalizeBackup(code)).digest('hex')

  const encrypt = (text: string) => {
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', key, iv)
    const data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()])
    return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64')
  }
  const decrypt = (stored: string) => {
    const bytes = Buffer.from(stored, 'base64')
    const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12))
    decipher.setAuthTag(bytes.subarray(12, 28))
    return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8')
  }

  const backupCodes = () =>
    Array.from({ length: BACKUP_CODES }, () => {
      const code = base32(randomBytes(7)).slice(0, 10)
      return `${code.slice(0, 5)}-${code.slice(5)}`
    })

  return {
    // Включает второй код и возвращает запасные: они показываются один раз.
    async enable(userId: string, secret: string): Promise<string[]> {
      const codes = backupCodes()
      await pool.query(
        `INSERT INTO user_totp (user_id, secret, backup_codes) VALUES ($1, $2, $3)
         ON CONFLICT (user_id) DO UPDATE SET secret = $2, backup_codes = $3, last_step = 0, created_at = now()`,
        [userId, encrypt(secret), codes.map(hashBackup)],
      )
      return codes
    },
    async newBackupCodes(userId: string): Promise<string[] | null> {
      const codes = backupCodes()
      const result = await pool.query('UPDATE user_totp SET backup_codes = $2 WHERE user_id = $1', [userId, codes.map(hashBackup)])
      return result.rowCount ? codes : null
    },
    async disable(userId: string): Promise<boolean> {
      return Boolean((await pool.query('DELETE FROM user_totp WHERE user_id = $1', [userId])).rowCount)
    },
    // Код из приложения или запасной. Оба действуют один раз, даже при одновременных запросах.
    async check(userId: string, code: string): Promise<boolean> {
      if (/^\d{6}$/.test(code)) {
        const found = await pool.query<{ secret: string }>('SELECT secret FROM user_totp WHERE user_id = $1', [userId])
        const step = found.rows[0] ? matchingStep(decrypt(found.rows[0].secret), code) : null
        if (step === null) return false
        const used = await pool.query('UPDATE user_totp SET last_step = $2 WHERE user_id = $1 AND last_step < $2', [userId, step])
        return Boolean(used.rowCount)
      }
      const used = await pool.query(
        'UPDATE user_totp SET backup_codes = array_remove(backup_codes, $2) WHERE user_id = $1 AND $2 = ANY(backup_codes)',
        [userId, hashBackup(code)],
      )
      return Boolean(used.rowCount)
    },
  }
}
export type SecondFactor = ReturnType<typeof createSecondFactor>
