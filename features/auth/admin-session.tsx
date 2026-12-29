'use client'

import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { meQuery } from './api'

// Вход администратора заканчивается и при открытой вкладке: тогда его данные убираются с экрана.
export function AdminSessionWatch() {
  const wasAdmin = useRef(false)
  const me = useQuery({
    ...meQuery,
    refetchInterval: (query) => (query.state.data?.roles.includes('admin') ? 60_000 : false),
    refetchIntervalInBackground: true,
  })
  useEffect(() => {
    if (me.data?.roles.includes('admin')) wasAdmin.current = true
    else if (me.data === null && wasAdmin.current) window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname)}`)
  }, [me.data])
  return null
}
