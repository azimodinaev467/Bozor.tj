import type { Product } from '@/features/catalog/data'

export const money = (n: number) => `${n.toLocaleString('ru-RU')} смн`
export const date = (days = 0) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toLocaleDateString('ru-RU')
}
export const off = (p: Product) => (p.old ? Math.round((1 - p.price / p.old) * 100) : 0)
