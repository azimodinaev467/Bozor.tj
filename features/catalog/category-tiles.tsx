import type { PublicCategory } from '@bozor/shared'
import Image from 'next/image'
import { IntentLink } from '@/components/intent-link'

export function CategoryTiles({ categories }: { categories: PublicCategory[] }) {
  return (
    <div className="grid grid-cols-3 gap-x-2.5 gap-y-4 sm:gap-x-5 sm:gap-y-5 md:grid-cols-6">
      {categories.map((category) => (
        <IntentLink key={category.id} href={`/category/${category.slug}`} className="group min-w-0 text-center">
          <span className="block aspect-square overflow-hidden rounded-2xl border border-line shadow-[0_8px_20px_-12px_var(--color-shadow-strong)] sm:rounded-[28px]">
            <Image
              src={category.image}
              alt={category.name}
              width={480}
              height={480}
              sizes="(max-width: 767px) 30vw, (max-width: 1279px) 15vw, 210px"
              className="h-full w-full object-cover motion-safe:transition-transform motion-safe:group-hover:scale-105"
            />
          </span>
          <span className="mt-1.5 block text-[13px] font-bold sm:text-base">{category.name}</span>
        </IntentLink>
      ))}
    </div>
  )
}
