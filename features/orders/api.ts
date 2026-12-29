'use client'

import {
  adminOrderSchema,
  adminPayoutSchema,
  adminReviewSchema,
  balanceSchema,
  settingsSchema,
  buyerOrderSchema,
  checkoutPreviewSchema,
  complaintSchema,
  deliveryInputSchema,
  pageSchema,
  paymentSchema,
  qrSchema,
  sellerOrderSchema,
  type CheckoutInput,
  type DecisionInput,
  type Settings,
  type DeliveryInput,
  type Payment,
} from '@bozor/shared'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { useState } from 'react'
import { api } from '@/features/auth/api'
import { filesForm, hasFiles, type Files } from './media'
import { cartKey } from '@/lib/query-keys'

export const orderKeys = {
  preview: ['checkout', 'preview'] as const,
  payment: (id: string) => ['checkout', id] as const,
  mine: ['orders'] as const,
  one: (id: string) => ['orders', id] as const,
  qr: (id: string) => ['orders', id, 'qr'] as const,
  complaints: ['admin', 'complaints'] as const,
  reviews: ['admin', 'reviews'] as const,
  payouts: ['admin', 'payouts'] as const,
  settings: ['admin', 'settings'] as const,
  balance: ['seller', 'balance'] as const,
  seller: ['seller', 'orders'] as const,
  admin: ['admin', 'orders'] as const,
  delivery: ['seller', 'delivery'] as const,
}

// Статусы меняются без участия этой вкладки, поэтому открытый список сам обновляется.
const REFRESH = 15_000

export const usePreview = () =>
  useQuery({
    queryKey: orderKeys.preview,
    staleTime: 0,
    queryFn: async () => checkoutPreviewSchema.parse(await api('/checkout/preview')),
  })

export function useCheckout() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (input: CheckoutInput) => paymentSchema.parse(await api('/checkout', input)),
    // Цена или остаток могли измениться: показываем свежие данные.
    onError: () => client.invalidateQueries({ queryKey: orderKeys.preview }),
    onSuccess: () => client.invalidateQueries({ queryKey: orderKeys.mine }),
  })
}

export const usePayment = (id: string) =>
  useQuery({
    queryKey: orderKeys.payment(id),
    queryFn: async () => paymentSchema.parse(await api(`/checkout/${id}`)),
    refetchInterval: (query) => (query.state.data?.status === 'pending' ? 5000 : false),
  })

export function useTestPay(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (ok: boolean) => paymentSchema.parse(await api(`/checkout/${id}/${ok ? 'test-pay' : 'test-fail'}`, {})),
    onSuccess: (payment: Payment) => {
      client.setQueryData(orderKeys.payment(id), payment)
      void client.invalidateQueries({ queryKey: cartKey })
      void client.invalidateQueries({ queryKey: orderKeys.mine })
    },
  })
}

export const useMyOrders = () =>
  useInfiniteQuery({
    queryKey: orderKeys.mine,
    queryFn: async ({ pageParam }) => pageSchema(buyerOrderSchema).parse(await api(`/orders${pageParam ? `?cursor=${pageParam}` : ''}`)),
    initialPageParam: '',
    getNextPageParam: (page) => page.nextCursor,
  })

export const useOrder = (id: string) =>
  useQuery({
    queryKey: orderKeys.one(id),
    queryFn: async () => buyerOrderSchema.parse(await api(`/orders/${id}`)),
    // Пока курьер едет, QR должен исчезнуть сам, как только заказ отсканирован.
    refetchInterval: (query) => {
      const status = query.state.data?.status
      return status === 'processing' ? 5000 : status === 'paid' ? REFRESH : false
    },
  })

// Действующий QR запрашивается только после «Показать QR» и не хранится после скрытия.
export const useQr = (id: string) =>
  useQuery({
    queryKey: orderKeys.qr(id),
    gcTime: 0,
    staleTime: 0,
    queryFn: async () => {
      const { token, expiresIn } = qrSchema.parse(await api(`/orders/${id}/qr`))
      return { token, until: Date.now() + expiresIn }
    },
    // Новый запрашиваем, когда кончается минута прежнего.
    refetchInterval: (query) => (query.state.data ? Math.max(1000, query.state.data.until - Date.now()) : false),
  })

export function useNotReceived(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api(`/orders/${id}/not-received`, {}),
    onSettled: () => client.invalidateQueries({ queryKey: orderKeys.mine }),
  })
}

export const useComplaints = () =>
  useInfiniteQuery({
    queryKey: orderKeys.complaints,
    refetchInterval: REFRESH,
    queryFn: async ({ pageParam }) =>
      pageSchema(complaintSchema).parse(await api(`/admin/complaints${pageParam ? `?cursor=${pageParam}` : ''}`)),
    initialPageParam: '',
    getNextPageParam: (page) => page.nextCursor,
  })

// Форма с фото и видео: отзыв или жалоба. Показывает, сколько уже отправлено.
export function useUpload(path: string) {
  const client = useQueryClient()
  const [percent, setPercent] = useState(0)
  const send = useMutation({
    mutationFn: async ({ data, files }: { data: object; files: Files }) => {
      setPercent(0)
      return api(path, await filesForm(data, files), undefined, setPercent)
    },
    onSettled: () => client.invalidateQueries({ queryKey: orderKeys.mine }),
  })
  return { ...send, percent: send.isPending && hasFiles(send.variables.files) ? percent : null }
}

export function useDecide(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: DecisionInput) => api(`/admin/complaints/${id}/decide`, input),
    onSettled: () => client.invalidateQueries({ queryKey: ['admin'] }),
  })
}

export const useAdminReviews = () =>
  useInfiniteQuery({
    queryKey: orderKeys.reviews,
    queryFn: async ({ pageParam }) =>
      pageSchema(adminReviewSchema).parse(await api(`/admin/reviews${pageParam ? `?cursor=${pageParam}` : ''}`)),
    initialPageParam: '',
    getNextPageParam: (page) => page.nextCursor,
  })

export function useHideReview(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (hidden: boolean) => api(`/admin/reviews/${id}/hide`, hidden ? {} : undefined, hidden ? undefined : 'DELETE'),
    onSettled: () => client.invalidateQueries({ queryKey: orderKeys.reviews }),
  })
}

export const useBalance = () =>
  useQuery({ queryKey: orderKeys.balance, queryFn: async () => balanceSchema.parse(await api('/seller/balance')) })

export const useAdminPayouts = () =>
  useInfiniteQuery({
    queryKey: orderKeys.payouts,
    refetchInterval: REFRESH,
    queryFn: async ({ pageParam }) =>
      pageSchema(adminPayoutSchema).parse(await api(`/admin/payouts${pageParam ? `?cursor=${pageParam}` : ''}`)),
    initialPageParam: '',
    getNextPageParam: (page) => page.nextCursor,
  })

export function usePay(shopId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (amount: number) => api(`/admin/payouts/${shopId}`, { amount }),
    onSettled: () => client.invalidateQueries({ queryKey: orderKeys.payouts }),
  })
}

export const useSettings = () =>
  useQuery({ queryKey: orderKeys.settings, queryFn: async () => settingsSchema.parse(await api('/admin/settings')) })

export function useSaveSettings() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (settings: Settings) => api('/admin/settings', settings, 'PUT'),
    onSuccess: () => client.invalidateQueries({ queryKey: orderKeys.settings }),
  })
}

export function useCancelOrder(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api(`/orders/${id}/cancel`, {}),
    onSettled: () => client.invalidateQueries({ queryKey: orderKeys.mine }),
  })
}

export const useSellerOrders = () =>
  useInfiniteQuery({
    queryKey: orderKeys.seller,
    refetchInterval: REFRESH,
    queryFn: async ({ pageParam }) =>
      pageSchema(sellerOrderSchema).parse(await api(`/seller/orders${pageParam ? `?cursor=${pageParam}` : ''}`)),
    initialPageParam: '',
    getNextPageParam: (page) => page.nextCursor,
  })

export type SellerAction = { kind: 'confirm' | 'arrived' } | { kind: 'cancel'; reason: string }

export function useSellerAction(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ kind, ...body }: SellerAction) => api(`/seller/orders/${id}/${kind}`, body),
    onSettled: () => client.invalidateQueries({ queryKey: orderKeys.seller }),
  })
}

export function useScan() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (token: string) => z.object({ orderId: z.string() }).parse(await api('/seller/orders/scan', { token })),
    onSettled: () => client.invalidateQueries({ queryKey: orderKeys.seller }),
  })
}

export const useAdminOrders = (id: string) =>
  useInfiniteQuery({
    queryKey: [...orderKeys.admin, id],
    refetchInterval: REFRESH,
    queryFn: async ({ pageParam }) => {
      const query = new URLSearchParams({ ...(id ? { id } : {}), ...(pageParam ? { cursor: pageParam } : {}) })
      return pageSchema(adminOrderSchema).parse(await api(`/admin/orders?${query}`))
    },
    initialPageParam: '',
    getNextPageParam: (page) => page.nextCursor,
  })

export function useAdminDeliver(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (reason: string) => api(`/admin/orders/${id}/delivered`, { reason }),
    onSettled: () => client.invalidateQueries({ queryKey: orderKeys.admin }),
  })
}

export const useDelivery = () =>
  useQuery({
    queryKey: orderKeys.delivery,
    queryFn: async () => deliveryInputSchema.parse(await api('/seller/delivery')),
  })

export function useSaveDelivery() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: DeliveryInput) => api('/seller/delivery', input, 'PUT'),
    onSuccess: () => client.invalidateQueries({ queryKey: ['seller'] }),
  })
}
