'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { api, useMe } from '@/features/auth/api'
import { currentSubscription, pushSupported, subscribeDevice } from './device'

const key = ['push'] as const

export type PushState =
  { state: 'unavailable' | 'unsupported' | 'denied' } | { state: 'off'; publicKey: string } | { state: 'on'; publicKey: string }

async function readState(): Promise<PushState> {
  const { key: publicKey } = z.object({ key: z.string().nullable() }).parse(await api('/me/push/key'))
  // Уведомления не настроены на сервере: предлагать нечего.
  if (!publicKey) return { state: 'unavailable' }
  if (!pushSupported()) return { state: 'unsupported' }
  if (Notification.permission === 'denied') return { state: 'denied' }
  const subscription = Notification.permission === 'granted' ? await currentSubscription() : null
  if (!subscription) return { state: 'off', publicKey }
  // Устройство могли подписать под другим аккаунтом: привязываем к тому, кто вошёл сейчас.
  await api('/me/push', subscription.toJSON(), 'PUT')
  return { state: 'on', publicKey }
}

export function usePushState() {
  const signedIn = !!useMe().data
  return useQuery({ queryKey: key, enabled: signedIn, staleTime: Infinity, queryFn: readState })
}

export function useEnablePush() {
  const client = useQueryClient()
  return useMutation({
    // Разрешение запрашивается прямо в обработчике нажатия (так требует Safari), сюда приходит его ответ.
    mutationFn: async ({ permission, publicKey }: { permission: Promise<NotificationPermission>; publicKey: string }) => {
      if ((await permission) !== 'granted') return
      const subscription = await subscribeDevice(publicKey).catch(() => {
        throw new Error('Браузер не смог включить уведомления. Повторите позже')
      })
      await api('/me/push', subscription.toJSON(), 'PUT')
    },
    onSettled: () => client.invalidateQueries({ queryKey: key }),
  })
}

export function useDisablePush() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const subscription = await currentSubscription()
      if (!subscription) return
      await api('/me/push', { endpoint: subscription.endpoint }, 'DELETE')
      await subscription.unsubscribe()
    },
    onSettled: () => client.invalidateQueries({ queryKey: key }),
  })
}

export const useTestPush = () => useMutation({ mutationFn: () => api('/me/push/test', {}) })
