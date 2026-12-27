import Link from 'next/link'
import { primary, surface } from '@/lib/styles'

export function Forbidden() {
  return (
    <div className="grid min-h-screen place-items-center bg-canvas p-4 text-ink">
      <div className={`${surface} grid w-full max-w-md justify-items-start gap-3 p-6 sm:p-8`}>
        <p className="text-sm font-semibold text-accent">403</p>
        <h1 className="text-2xl font-extrabold">Нет доступа</h1>
        <p className="text-sm text-muted">У вашей учётной записи нет прав на эту страницу.</p>
        <Link href="/" className={primary}>
          На главную
        </Link>
      </div>
    </div>
  )
}
