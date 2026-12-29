'use client'

import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { Icon } from '@/components/icon'

export function Modal({
  title,
  children,
  close,
  sheet = false,
}: {
  title: string
  children: ReactNode
  close: () => void
  sheet?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    d?.showModal()
    return () => {
      if (d?.open) d.close()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
      className={`fixed max-h-[90dvh] w-[min(100%-24px,32rem)] overflow-y-auto rounded-3xl border border-line bg-surface p-5 text-ink backdrop:bg-ink/50 ${sheet ? 'inset-x-0 top-auto bottom-0 m-0 mx-auto sm:inset-0 sm:m-auto' : 'inset-0 m-auto'}`}
    >
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="text-xl font-bold">{title}</h2>
        <button
          // Окно бывает внутри формы: закрытие не должно её отправлять.
          type="button"
          autoFocus
          aria-label="Закрыть"
          onClick={close}
          className="grid size-11 cursor-pointer place-items-center rounded-xl hover:bg-soft"
        >
          <Icon name="close" />
        </button>
      </div>
      {children}
    </dialog>
  )
}
