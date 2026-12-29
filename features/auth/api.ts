'use client'

import { apiErrorSchema, BACKGROUND_HEADER, userSchema, type User } from '@bozor/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { shrinkPhoto } from '@/lib/image'
import { forgetDevice } from '@/features/push/device'
import { meKey } from '@/lib/query-keys'
import { withoutPerson } from './activity'

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

// Ошибка связи или сервера: такое действие есть смысл повторить.
export const isConnectionError = (error: Error | null) => error instanceof ApiRequestError && (error.status === 0 || error.status >= 500)

const offline = () => new ApiRequestError(0, 'NETWORK', 'Нет связи с сервером. Проверьте интернет')

interface Reply {
  status: number
  json: unknown
}

async function send(url: string, method: string, body?: object): Promise<Reply> {
  // FormData уходит как есть: браузер сам ставит границы multipart.
  const isForm = body instanceof FormData
  const response = await fetch(url, {
    method,
    headers: {
      ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}),
      ...(withoutPerson() ? { [BACKGROUND_HEADER]: '1' } : {}),
    },
    body: isForm ? body : body ? JSON.stringify(body) : undefined,
    // Файлы на медленной сети идут долго, их не обрываем.
    signal: isForm ? undefined : AbortSignal.timeout(60_000),
  })
  return { status: response.status, json: response.status === 204 ? null : await response.json().catch(() => null) }
}

// fetch не сообщает, сколько уже отправлено, поэтому файлы с процентами идут через XMLHttpRequest.
function upload(url: string, method: string, body: FormData, onProgress: (percent: number) => void): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open(method, url)
    request.responseType = 'json'
    request.upload.onprogress = (event) => event.lengthComputable && onProgress(Math.round((event.loaded / event.total) * 100))
    request.onload = () => resolve({ status: request.status, json: request.response })
    request.onerror = request.onabort = () => reject(offline())
    request.send(body)
  })
}

export async function api(
  path: string,
  body?: object,
  method?: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  onProgress?: (percent: number) => void,
): Promise<unknown> {
  const url = `/api/v1${path}`
  const verb = method ?? (body ? 'POST' : 'GET')
  const reply = await (onProgress && body instanceof FormData ? upload(url, verb, body, onProgress) : send(url, verb, body)).catch(() => {
    throw offline()
  })
  if (reply.status === 204) return undefined
  if (reply.status >= 400) {
    const failure = apiErrorSchema.safeParse(reply.json)
    const error = failure.success ? failure.data.error : { code: 'UNKNOWN', message: 'Сервер недоступен. Повторите позже' }
    throw new ApiRequestError(reply.status, error.code, error.message)
  }
  return (reply.json as { data: unknown }).data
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

export function useSetAvatar() {
  const client = useQueryClient()
  const [percent, setPercent] = useState<number | null>(null)
  const save = useMutation({
    mutationFn: async (file: File) => {
      const body = new FormData()
      body.set('avatar', await shrinkPhoto(file))
      setPercent(0)
      return userSchema.parse(await api('/me/avatar', body, 'PUT', setPercent))
    },
    onSuccess: (user) => client.setQueryData(meKey, user),
    onSettled: () => setPercent(null),
  })
  return { ...save, percent }
}

export function useLogout(everywhere = false) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      await api(everywhere ? '/auth/logout-all' : '/auth/logout', {})
      // Заказы этого аккаунта не должны приходить на устройство после выхода.
      await forgetDevice().catch(() => undefined)
    },
    onSuccess: () => {
      client.clear()
      window.location.assign('/')
    },
  })
}
