'use client'

import { useMutation } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { api } from './api'

export function useCode(purpose: 'register' | 'reset_password') {
  const [left, setLeft] = useState(0)
  const [sent, setSent] = useState(false)
  const send = useMutation({
    mutationFn: (phone: string) => api('/auth/sms', { phone, purpose }),
    onSuccess: () => {
      setSent(true)
      setLeft(60)
    },
  })
  useEffect(() => {
    if (!left) return
    const id = setTimeout(() => setLeft(left - 1), 1000)
    return () => clearTimeout(id)
  }, [left])
  return { send, sent, left }
}
