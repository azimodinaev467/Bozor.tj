'use client'

import { useLayoutEffect, useRef, type ButtonHTMLAttributes } from 'react'
import { progress } from '@/lib/progress'

function useHold(kind: 'page' | 'action', active: boolean) {
  useLayoutEffect(() => (active ? progress.hold(kind) : undefined), [kind, active])
}

// Ставится внутрь скелетонов: пока они на экране, сверху идёт полоска.
export function PageWaiting() {
  useHold('page', true)
  return null
}

// Кнопка, которая крутит значок, пока идёт запрос. Подпись остаётся на месте невидимой,
// поэтому размер кнопки не меняется.
export function BusyButton({
  busy,
  disabled,
  className = '',
  children,
  onClick,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { busy: boolean }) {
  useHold('action', busy)
  // Двойное касание может прийти раньше, чем кнопка успеет заблокироваться. Время берём у самого нажатия.
  const pressed = useRef(-Infinity)
  // Запрос закончился — следующее нажатие уже не случайное: та же кнопка может вести к следующему шагу.
  useLayoutEffect(() => {
    if (!busy) return
    return () => void (pressed.current = -Infinity)
  }, [busy])
  return (
    <button
      {...props}
      className={`relative ${className}`}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      onClick={(event) => {
        if (event.timeStamp - pressed.current < 500) return event.preventDefault()
        pressed.current = event.timeStamp
        onClick?.(event)
      }}
    >
      <span className={`inline-flex items-center justify-center gap-2 ${busy ? 'vanish-late' : ''}`}>{children}</span>
      {busy && (
        <span aria-hidden className="appear-late absolute inset-0 grid place-items-center">
          <span className="size-5 animate-spin rounded-full border-2 border-current border-r-transparent" />
        </span>
      )}
    </button>
  )
}

export function UploadProgress({ percent, what = 'фото' }: { percent: number | null; what?: string }) {
  if (percent === null) return null
  return (
    <div role="status" className="appear-late grid gap-2 text-lg font-bold">
      <span>{percent < 100 ? `Загрузка ${what}: ${percent}%` : 'Файлы отправлены, обрабатываем…'}</span>
      <span className="h-3 overflow-hidden rounded-full bg-soft">
        <span className="block h-full bg-brand" style={{ width: `${percent}%` }} />
      </span>
      <span className="text-base font-semibold">Подождите, не закрывайте страницу</span>
    </div>
  )
}
