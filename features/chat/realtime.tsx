'use client'

import { SOCKET_PATH, type User } from '@bozor/shared'
import { notifyManager, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { chatKey, meKey } from '@/lib/query-keys'

// Одно соединение на вкладку, только для вошедших. Библиотека загружается после входа.
export function ChatRealtime() {
  const client = useQueryClient()
  // Пользователя только подсматриваем в кеше. useQuery здесь создал бы пустую запись раньше, чем
  // защищённая страница передаст свою, и её первая отрисовка не совпала бы с серверной.
  const subscribe = useCallback((changed: () => void) => client.getQueryCache().subscribe(notifyManager.batchCalls(changed)), [client])
  const userId = useSyncExternalStore(
    subscribe,
    () => client.getQueryData<User | null>(meKey)?.id,
    () => undefined,
  )
  useEffect(() => {
    if (!userId) return
    let stopped = false
    let disconnect = () => {}
    void import('socket.io-client').then(({ io }) => {
      if (stopped) return
      const socket = io({ path: SOCKET_PATH, addTrailingSlash: false })
      const refresh = () => void client.invalidateQueries({ queryKey: chatKey })
      socket.on('chat', refresh)
      // Пока связи не было, сообщения могли прийти.
      socket.io.on('reconnect', refresh)
      disconnect = () => socket.disconnect()
    })
    return () => {
      stopped = true
      disconnect()
    }
  }, [userId, client])
  return null
}
