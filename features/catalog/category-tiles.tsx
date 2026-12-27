import { categories } from '@/features/catalog/data'
import { useStore } from '@/features/demo/store'

export function CategoryTiles() {
  const { cat } = useStore()
  return (
    <div className="grid grid-cols-3 gap-x-2.5 gap-y-4 sm:gap-x-5 sm:gap-y-5 md:grid-cols-5">
      {categories.map(([label, file]) => (
        <button key={label} onClick={() => cat(label)} className="group min-w-0 cursor-pointer text-center">
          <span className="block aspect-square overflow-hidden rounded-2xl border border-line shadow-[0_8px_20px_-12px_rgba(125,82,48,.5)] sm:rounded-[28px]">
            <img
              src={`/bazar/cat-${file}.webp`}
              alt=""
              className="h-full w-full object-cover motion-safe:transition-transform motion-safe:group-hover:scale-105"
            />
          </span>
          <span className="mt-1.5 block text-[13px] font-bold sm:text-base">{label}</span>
        </button>
      ))}
    </div>
  )
}
