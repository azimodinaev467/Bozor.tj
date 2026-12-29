'use client'

import type { User } from '@bozor/shared'
import { Avatar } from '@/components/avatar'
import { UploadProgress } from '@/components/busy'
import { PickButton } from '@/components/file-picker'
import { useSetAvatar } from './api'
import { FormError } from './auth-card'

export function AvatarField({ user }: { user: User }) {
  const save = useSetAvatar()
  return (
    <div className="flex w-full flex-wrap items-center gap-3 border-t border-line pt-3">
      <Avatar name={user.name} src={user.avatar} className="size-16 text-2xl" />
      <div className="min-w-0 flex-1 sm:max-w-xs">
        <PickButton
          kind="photo"
          selfie
          label={user.avatar ? 'Сменить фото' : 'Добавить фото'}
          busy={save.isPending}
          onPick={([file]) => file && save.mutate(file)}
        />
      </div>
      <p className="w-full text-base text-muted">Нажмите, чтобы добавить своё фото. Можно не добавлять.</p>
      <div className="w-full empty:hidden">
        <UploadProgress percent={save.percent} />
        <FormError error={save.error} retry={() => save.variables && save.mutate(save.variables)} />
      </div>
    </div>
  )
}
