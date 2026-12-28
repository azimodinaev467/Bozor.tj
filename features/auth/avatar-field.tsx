'use client'

import type { User } from '@bozor/shared'
import { useRef } from 'react'
import { Avatar } from '@/components/avatar'
import { BusyButton, UploadProgress } from '@/components/busy'
import { secondary } from '@/lib/styles'
import { useSetAvatar } from './api'
import { FormError } from './auth-card'

export function AvatarField({ user }: { user: User }) {
  const input = useRef<HTMLInputElement>(null)
  const save = useSetAvatar()
  return (
    <div className="flex w-full flex-wrap items-center gap-3 border-t border-line pt-3">
      <Avatar name={user.name} src={user.avatar} className="size-16 text-2xl" />
      <BusyButton type="button" className={secondary} busy={save.isPending} onClick={() => input.current?.click()}>
        {user.avatar ? 'Сменить фото' : 'Добавить фото'}
      </BusyButton>
      <input
        ref={input}
        type="file"
        hidden
        aria-label="Фото профиля"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          const file = e.target.files?.[0]
          // Чтобы тот же файл можно было выбрать ещё раз после ошибки.
          e.target.value = ''
          if (file) save.mutate(file)
        }}
      />
      <div className="w-full empty:hidden">
        <UploadProgress percent={save.percent} />
        <FormError error={save.error} retry={() => save.variables && save.mutate(save.variables)} />
      </div>
    </div>
  )
}
