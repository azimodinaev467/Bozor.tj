import { pageMeta } from '@/lib/seo'
import Link from 'next/link'

const rules = [
  'Магазин открывается только после проверки заявки администратором.',
  'Публиковать объявления может одобренный продавец с активной подпиской. Без подписки объявления скрываются, но не удаляются.',
  'Покупатели платят только онлайн, деньги поступают на счёт площадки.',
  'Деньги за заказ доступны к выплате через 7 дней после доставки, если по нему нет жалобы.',
  'Покупатель проверяет товар и показывает QR, продавец сканирует его. Если отсканировать нельзя, доставку отмечает администратор. Если покупатель пишет, что не получил заказ, выплата по нему замораживается.',
  'Комиссию и цену подписки назначает площадка.',
  'Администратор может скрыть объявление или заблокировать продавца за нарушения.',
]

export const metadata = pageMeta({
  title: 'Правила для продавцов',
  description: 'Как открыть магазин на Bozor.tj, публиковать объявления и получать деньги за продажи.',
  path: '/rules',
})

export default function Page() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-xl bg-canvas p-4 text-ink sm:py-8">
      <Link href="/" className="text-sm font-semibold text-brand underline">
        ← На главную
      </Link>
      <h1 className="mt-3 text-3xl font-extrabold tracking-tight">Правила для продавцов</h1>
      <p className="mt-2 text-sm font-semibold text-danger">Черновик. Окончательный текст будет опубликован до запуска.</p>
      <ol className="mt-4 grid list-decimal gap-3 pl-5 text-sm">
        {rules.map((rule) => (
          <li key={rule}>{rule}</li>
        ))}
      </ol>
    </main>
  )
}
