'use client'

import { useState } from 'react'
import { categories, type Product } from '@/features/catalog/data'

export function Photo({ p, zoom = false }: { p: Product; zoom?: boolean }) {
  const [error, setError] = useState(false)
  const cat = categories.find((c) => c[0] === p.category) || categories[0]
  const src = p.image && !error ? `/bazar/${p.image}.webp` : `/bazar/cat-${cat[1]}.webp`
  return (
    <img src={src} onError={() => setError(true)} alt={p.name} className={`h-full w-full object-cover ${zoom ? 'scale-[1.35]' : ''}`} />
  )
}
