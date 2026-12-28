'use client'

import { pageSchema, sellerProductSchema, type ProductInput } from '@bozor/shared'
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '@/features/auth/api'

const key = ['seller', 'products'] as const

export const useMyProducts = () =>
  useInfiniteQuery({
    queryKey: key,
    queryFn: async ({ pageParam }) =>
      pageSchema(sellerProductSchema).parse(await api(`/seller/products${pageParam ? `?cursor=${pageParam}` : ''}`)),
    initialPageParam: '',
    getNextPageParam: (page) => page.nextCursor,
  })

export function useSaveProduct() {
  const client = useQueryClient()
  const [percent, setPercent] = useState(0)
  const save = useMutation({
    mutationFn: ({ id, data, photos }: { id?: string; data: ProductInput; photos: File[] }) => {
      const body = new FormData()
      body.set('data', JSON.stringify(data))
      for (const photo of photos) body.append('photos', photo)
      setPercent(0)
      const onProgress = photos.length ? setPercent : undefined
      return id ? api(`/seller/products/${id}`, body, 'PATCH', onProgress) : api('/seller/products', body, undefined, onProgress)
    },
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
  })
  return { ...save, percent: save.isPending && save.variables.photos.length ? percent : null }
}

export function useDeleteProduct() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api(`/seller/products/${id}`, undefined, 'DELETE'),
    onSettled: () => client.invalidateQueries({ queryKey: key }),
  })
}
