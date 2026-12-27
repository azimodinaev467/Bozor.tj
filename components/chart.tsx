import { money, date } from '@/lib/format'
import { surface } from '@/lib/styles'

export function Chart({ values }: { values: number[] }) {
  const max = Math.max(...values, 1)
  return (
    <div className={`${surface} p-5 sm:p-7`}>
      <h3 className="text-lg font-bold">Динамика за 7 дней</h3>
      <p className="mt-1 text-sm text-muted">Выручка, смн</p>
      <div className="mt-5 grid grid-cols-7 gap-2 sm:gap-5">
        {values.map((v, i) => (
          <div key={i} className="flex min-w-0 flex-col items-center gap-2">
            <div className="flex h-36 w-full items-end justify-center border-b border-line">
              <div
                role="img"
                aria-label={`${date(i - 6)}: ${money(v)}`}
                title={money(v)}
                className="w-full max-w-14 rounded-t-lg bg-caramel"
                style={{ height: `${(v / max) * 100}%`, minHeight: 3 }}
              />
            </div>
            <span className="text-xs text-muted">{date(i - 6).slice(0, 5)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
