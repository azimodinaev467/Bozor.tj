'use client'

import { botChallengeSchema } from '@bozor/shared'
import { useMutation } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { solve } from '@/lib/pow'
import { api } from './api'

export function useCode(purpose: 'register' | 'reset_password') {
  const [left, setLeft] = useState(0)
  const [sent, setSent] = useState(false)
  const send = useMutation({
    mutationFn: async (phone: string) => {
      // Перед отправкой SMS браузер решает небольшую задачу: так боты не тратят деньги на сообщения.
      const { challenge, bits } = botChallengeSchema.parse(await api('/auth/sms/challenge', {}))
      return api('/auth/sms', { phone, purpose, challenge, nonce: await solve(challenge, bits) })
    },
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
