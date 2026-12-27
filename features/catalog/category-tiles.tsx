import type { PublicCategory } from '@bozor/shared'
import Link from 'next/link'

export function CategoryTiles({ categories }: { categories: PublicCategory[] }) {
  return (
    <div className="grid grid-cols-3 gap-x-2.5 gap-y-4 sm:gap-x-5 sm:gap-y-5 md:grid-cols-5">
      {categories.map((category) => (
        <Link key={category.id} href={`/category/${category.slug}`} className="group min-w-0 text-center">
          <span className="block aspect-square overflow-hidden rounded-2xl border border-line shadow-[0_8px_20px_-12px_rgba(125,82,48,.5)] sm:rounded-[28px]">
            <img
              src={category.image}
              alt=""
              className="h-full w-full object-cover motion-safe:transition-transform motion-safe:group-hover:scale-105"
            />
          </span>
          <span className="mt-1.5 block text-[13px] font-bold sm:text-base">{category.name}</span>
        </Link>
      ))}
    </div>
  )
}
