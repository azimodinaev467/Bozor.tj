'use client'

import { cartSchema, favoritesSchema, type CartItem, type ProductCard } from '@bozor/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, isConnectionError, useMe } from '@/features/auth/api'
import { useNotify } from '@/features/shop/notice'
import { cartKey, favoritesKey } from '@/lib/query-keys'

const staleTime = 5 * 60_000

export function useCart(refetchOnMount: 'always' | boolean = true) {
  const me = useMe()
  return useQuery({
    queryKey: cartKey,
    queryFn: async () => cartSchema.parse(await api('/cart')),
    enabled: !!me.data,
    staleTime,
    refetchOnMount,
  })
}

export function useFavorites(refetchOnMount: 'always' | boolean = true) {
  const me = useMe()
  return useQuery({
    queryKey: favoritesKey,
    queryFn: async () => favoritesSchema.parse(await api('/me/favorites')),
    enabled: !!me.data,
    staleTime,
    refetchOnMount,
  })
}

interface Entry<T> {
  item: T
  index: number
}
const find = <T extends { id: string }>(list: T[] | undefined, id: string): Entry<T> | undefined => {
  const index = list?.findIndex((item) => item.id === id) ?? -1
  const item = list?.[index]
  return item && { item, index }
}

// Откат только одного товара: другие нажатия, сделанные следом, не теряются.
export function restoreItem<T extends { id: string }>(list: T[], id: string, before: Entry<T> | undefined): T[] {
  const rest = list.filter((item) => item.id !== id)
  return before ? [...rest.slice(0, before.index), before.item, ...rest.slice(before.index)] : rest
}

export interface CartChange {
  product: ProductCard & { stock?: number | null }
  to: 'add' | number // 0 — убрать
}

export function applyCart(list: CartItem[], { product, to }: CartChange): CartItem[] {
  if (to === 0) return list.filter((item) => item.id !== product.id)
  const current = find(list, product.id)
  if (!current) return [{ ...product, stock: product.stock ?? null, qty: to === 'add' ? 1 : to }, ...list]
  return list.map((item) => (item.id === product.id ? { ...item, qty: to === 'add' ? item.qty + 1 : to } : item))
}

// Общее для обоих списков: сразу меняем кэш, при ошибке возвращаем, в конце сверяемся с сервером.
function useOptimistic<T extends { id: string }, V extends { product: ProductCard }>(
  key: typeof cartKey | typeof favoritesKey,
  send: (change: V) => Promise<unknown>,
  apply: (list: T[], change: V) => T[],
  // Сердечко должно закраситься, даже если список ещё не успел загрузиться.
  fromEmpty = false,
) {
  const client = useQueryClient()
  const notify = useNotify()
  const mutation = useMutation({
    mutationKey: key,
    scope: { id: key[0] }, // запросы идут по одному, в порядке нажатий
    mutationFn: send,
    onMutate: async (change: V) => {
      await client.cancelQueries({ queryKey: key })
      const before = find(client.getQueryData<T[]>(key), change.product.id)
      client.setQueryData<T[]>(key, (list) => (list || fromEmpty ? apply(list ?? [], change) : undefined))
      return { before }
    },
    onError: (error, change, context) => {
      client.setQueryData<T[]>(key, (list) => list && restoreItem(list, change.product.id, context?.before))
      notify(error.message, isConnectionError(error) ? () => mutation.mutate(change) : undefined)
    },
    onSettled: () => {
      if (client.isMutating({ mutationKey: key }) === 1) void client.invalidateQueries({ queryKey: key })
    },
  })
  return mutation
}

export const useCartChange = () =>
  useOptimistic<CartItem, CartChange>(
    cartKey,
    ({ product, to }) => {
      const path = `/cart/${product.id}`
      if (to === 'add') return api(path, undefined, 'POST')
      return to === 0 ? api(path, undefined, 'DELETE') : api(path, { qty: to }, 'PUT')
    },
    applyCart,
  )

export const useFavoriteChange = () =>
  useOptimistic<ProductCard, { product: ProductCard; on: boolean }>(
    favoritesKey,
    ({ product, on }) => api(`/me/favorites/${product.id}`, undefined, on ? 'PUT' : 'DELETE'),
    (list, { product, on }) => {
      const rest = list.filter((item) => item.id !== product.id)
      return on ? [product, ...rest] : rest
    },
    true,
  )
