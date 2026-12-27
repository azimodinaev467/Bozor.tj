import { privateMeta } from '@/lib/seo'
import Link from 'next/link'
import { primary, surface } from '@/lib/styles'

// Своя страница 404: стандартная страница Next.js белая.
export const metadata = privateMeta('Страница не найдена', 'Такой страницы на Bozor.tj нет.')

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-canvas p-4 text-ink">
      <div className={`${surface} grid w-full max-w-md gap-3 p-6`}>
        <p className="text-sm font-bold text-accent">404</p>
        <h1 className="text-2xl font-extrabold">Страница не найдена</h1>
        <p className="text-sm text-muted">Возможно, товар сняли с продажи или в адресе ошибка.</p>
        <Link href="/" className={`${primary} justify-self-start`}>
          На главную
        </Link>
      </div>
    </main>
  )
}
