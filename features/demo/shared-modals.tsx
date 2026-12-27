'use client'

import { useStore } from '@/features/demo/store'

export function SharedModals() {
  const { notice } = useStore()
  return (
    <>
      {notice && (
        <div
          role="status"
          className="fixed right-4 bottom-24 z-20 max-w-[calc(100%-2rem)] rounded-2xl bg-brand-dark px-4 py-3 text-sm font-semibold text-white shadow-lg lg:bottom-5"
        >
          {notice}
        </div>
      )}
    </>
  )
}
