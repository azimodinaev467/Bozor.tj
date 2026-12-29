import { userSchema, type User } from '@bozor/shared'
import { cookies } from 'next/headers'
import { cache } from 'react'

const API_URL = process.env.API_URL || 'http://127.0.0.1:4000'

// Права проверяет API; здесь только решается, какую страницу показать.
export const getSession = cache(async (): Promise<User | null> => {
  const jar = await cookies()
  const cookie = jar.get('__Host-sid') ?? jar.get('sid')
  if (!cookie) return null
  const response = await fetch(`${API_URL}/api/v1/auth/me`, {
    headers: { cookie: `${cookie.name}=${encodeURIComponent(cookie.value)}` },
    cache: 'no-store',
  })
  if (response.status === 401) return null
  if (!response.ok) throw new Error(`API ответил ${response.status}`)
  return userSchema.parse((await response.json()).data)
})
