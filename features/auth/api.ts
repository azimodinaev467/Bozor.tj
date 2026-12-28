'use client'

import { apiErrorSchema, userSchema, type User } from '@bozor/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { meKey } from '@/lib/query-keys'

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

export async function api(path: string, body?: object, method?: 'POST' | 'PUT' | 'PATCH' | 'DELETE'): Promise<unknown> {
  // FormData уходит как есть: браузер сам ставит границы multipart.
  const isJson = body !== undefined && !(body instanceof FormData)
  const response = await fetch(`/api/v1${path}`, {
    method: method ?? (body ? 'POST' : 'GET'),
    headers: isJson ? { 'Content-Type': 'application/json' } : undefined,
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  }).catch(() => {
    throw new ApiRequestError(0, 'NETWORK', 'Нет связи с сервером')
  })
  if (response.status === 204) return undefined
  const json: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const failure = apiErrorSchema.safeParse(json)
    const error = failure.success ? failure.data.error : { code: 'UNKNOWN', message: 'Сервер недоступен. Повторите позже' }
    throw new ApiRequestError(response.status, error.code, error.message)
  }
  return (json as { data: unknown }).data
}

export { meKey }

export const meQuery = {
  queryKey: meKey,
  // Вход и выход перезагружают страницу, поэтому чаще раза в минуту спрашивать незачем.
  staleTime: 60_000,
  queryFn: async (): Promise<User | null> => {
    try {
      return userSchema.parse(await api('/auth/me'))
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) return null
      throw error
    }
  },
}

export const useMe = () => useQuery(meQuery)

export function useLogout() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api('/auth/logout', {}),
    onSuccess: () => {
      client.clear()
      window.location.assign('/')
    },
  })
}
