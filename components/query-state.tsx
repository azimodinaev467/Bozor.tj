import { secondary, surface } from '@/lib/styles'
import { PageWaiting } from './busy'

export function Loading() {
  return (
    <p role="status" className="appear-late p-4 text-muted">
      <PageWaiting />
      Загрузка…
    </p>
  )
}

export function Empty({ children }: { children: string }) {
  return <p className={`${surface} p-5 text-muted`}>{children}</p>
}

export function LoadError({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <div role="alert" className={`${surface} flex flex-wrap items-center justify-between gap-3 p-5`}>
      <p className="text-danger">{error.message}</p>
      <button className={secondary} onClick={retry}>
        Повторить
      </button>
    </div>
  )
}
