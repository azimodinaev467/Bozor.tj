'use client'

import {
  adminApplicationSchema,
  adminShopSchema,
  applicationSchema,
  categorySchema,
  pageSchema,
  sellerShopSchema,
  type ApplicationStatus,
} from '@bozor/shared'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { z } from 'zod'
import { api } from '@/features/auth/api'

export const sellerKeys = {
  mine: ['seller-application', 'mine'] as const,
  shop: ['seller', 'shop'] as const,
  categories: ['categories'] as const,
  admin: ['admin', 'applications'] as const,
  adminShops: ['admin', 'shops'] as const,
}

export const useCategories = () =>
  useQuery({ queryKey: sellerKeys.categories, queryFn: async () => z.array(categorySchema).parse(await api('/categories')) })

export const useMyApplication = () =>
  useQuery({
    queryKey: sellerKeys.mine,
    queryFn: async () => applicationSchema.nullable().parse(await api('/seller-applications/mine')),
  })

export const useShop = (enabled: boolean) =>
  useQuery({ queryKey: sellerKeys.shop, enabled, queryFn: async () => sellerShopSchema.parse(await api('/seller/shop')) })

export function useSubmitApplication() {
  const client = useQueryClient()
  const [percent, setPercent] = useState(0)
  const submit = useMutation({
    mutationFn: async ({ data, logo }: { data: object; logo?: File }) => {
      const body = new FormData()
      body.set('data', JSON.stringify(data))
      if (logo) body.set('logo', logo)
      setPercent(0)
      return api('/seller-applications', body, undefined, logo ? setPercent : undefined)
    },
    // И после ошибки тоже: заявка могла уже быть подана из другой вкладки.
    onSettled: () => client.invalidateQueries({ queryKey: sellerKeys.mine }),
  })
  return { ...submit, percent: submit.isPending && submit.variables.logo ? percent : null }
}

export const useAdminApplications = (status: ApplicationStatus) =>
  useInfiniteQuery({
    queryKey: [...sellerKeys.admin, status],
    queryFn: async ({ pageParam }) =>
      pageSchema(adminApplicationSchema).parse(await api(`/admin/applications?status=${status}${pageParam ? `&cursor=${pageParam}` : ''}`)),
    initialPageParam: '',
    getNextPageParam: (page) => page.nextCursor,
  })

export const useAdminShops = () =>
  useInfiniteQuery({
    queryKey: sellerKeys.adminShops,
    queryFn: async ({ pageParam }) =>
      pageSchema(adminShopSchema).parse(await api(`/admin/shops${pageParam ? `?cursor=${pageParam}` : ''}`)),
    initialPageParam: '',
    getNextPageParam: (page) => page.nextCursor,
  })

export function useSubscription() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ shopId, on }: { shopId: string; on: boolean }) =>
      api(`/admin/shops/${shopId}/subscription`, on ? {} : undefined, on ? undefined : 'DELETE'),
    onSettled: () => client.invalidateQueries({ queryKey: sellerKeys.adminShops }),
  })
}

export function useBlockShop(shopId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (blocked: boolean) => api(`/admin/shops/${shopId}/block`, blocked ? {} : undefined, blocked ? undefined : 'DELETE'),
    // Статус магазина виден и в списке магазинов, и в жалобах.
    onSettled: () => client.invalidateQueries({ queryKey: ['admin'] }),
  })
}

export function useReview() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      reason === undefined ? api(`/admin/applications/${id}/approve`, {}) : api(`/admin/applications/${id}/reject`, { reason }),
    onSettled: () => client.invalidateQueries({ queryKey: sellerKeys.admin }),
  })
}
