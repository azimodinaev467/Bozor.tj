import { Icon } from '@/components/icon'
import { money, off } from '@/lib/format'
import { surface } from '@/lib/styles'
import type { Product } from '@/features/catalog/data'
import { Photo } from '@/features/catalog/photo'
import { useStore } from '@/features/demo/store'

export function ProductCard({ p }: { p: Product }) {
  const { favorites, setNotice, add, love, open } = useStore()
  return (
    <article className={`${surface} min-w-0 overflow-hidden`}>
      <div className="relative aspect-[1.1] overflow-hidden bg-soft">
        <button
          onClick={() => open(p.id)}
          aria-label={`Открыть: ${p.name}`}
          className="block h-full w-full cursor-pointer motion-safe:transition-transform motion-safe:hover:scale-[1.03]"
        >
          <Photo p={p} />
        </button>
        {(p.old || p.badge) && (
          <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-brand px-3 py-1 text-sm font-bold text-white">
            {p.old ? `−${off(p)}%` : p.badge}
          </span>
        )}
        <button
          onClick={() => love(p.id)}
          aria-label="Избранное"
          aria-pressed={favorites.includes(p.id)}
          className="absolute top-2 right-2 grid size-11 cursor-pointer place-items-center rounded-full bg-surface/90 text-accent hover:bg-surface"
        >
          <Icon name="heart" size={20} fill={favorites.includes(p.id)} />
        </button>
      </div>
      <div className="p-3 sm:p-4">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <strong className="text-lg font-extrabold text-price sm:text-xl">{money(p.price)}</strong>
          {p.old && <del className="text-sm text-muted">{money(p.old)}</del>}
        </div>
        <button
          onClick={() => open(p.id)}
          className="mt-1 min-h-11 w-full cursor-pointer text-left text-sm font-semibold hover:text-accent"
        >
          {p.name}
        </button>
        <div className="mt-1 flex items-center justify-between gap-1">
          <div className="flex items-center gap-1 text-sm text-muted">
            <span className="text-caramel">
              <Icon name="star" size={15} fill />
            </span>
            <b className="text-ink">{String(p.rating).replace('.', ',')}</b>
            <span>({p.reviews})</span>
          </div>
          <button
            onClick={() => {
              add(p.id)
              setNotice('Товар добавлен в корзину')
            }}
            aria-label={`В корзину: ${p.name}`}
            className="grid size-11 cursor-pointer place-items-center rounded-2xl bg-soft text-accent hover:bg-brand hover:text-white"
          >
            <Icon name="cart" size={20} />
          </button>
        </div>
      </div>
    </article>
  )
}
