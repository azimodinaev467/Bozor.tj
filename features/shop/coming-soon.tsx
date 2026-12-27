import Link from 'next/link'
import { primary, surface } from '@/lib/styles'

export function ComingSoon({ title, children }: { title: string; children: string }) {
  return (
    <>
      <h1 className="mb-5 text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h1>
      <div className={`${surface} grid justify-items-start gap-4 p-6`}>
        <p className="text-muted">{children}</p>
        <Link href="/catalog" className={primary}>
          Перейти в каталог
        </Link>
      </div>
    </>
  )
}
