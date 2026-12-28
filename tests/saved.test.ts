import type { CartItem, ProductCard } from '@bozor/shared'
import { describe, expect, it } from 'vitest'
import { applyCart, restoreItem } from '@/features/saved/api'

const card = (id: string): ProductCard => ({
  id,
  title: `Товар ${id}`,
  price: 10,
  oldPrice: null,
  image: null,
  shopName: 'М',
  inStock: true,
})
const item = (id: string, qty: number): CartItem => ({ ...card(id), qty, stock: null })

describe('корзина меняется сразу, без ответа сервера', () => {
  it('добавляет новый, увеличивает, задаёт и убирает', () => {
    expect(applyCart([], { product: card('1'), to: 'add' })).toEqual([item('1', 1)])
    expect(applyCart([item('1', 1)], { product: card('1'), to: 'add' })).toEqual([item('1', 2)])
    expect(applyCart([item('1', 2)], { product: card('1'), to: 5 })).toEqual([item('1', 5)])
    expect(applyCart([item('1', 2), item('2', 1)], { product: card('1'), to: 0 })).toEqual([item('2', 1)])
  })

  it('при ошибке возвращает только этот товар, соседние изменения остаются', () => {
    const before = [item('1', 1), item('2', 1), item('3', 1)]
    const removed = applyCart(before, { product: card('2'), to: 0 })
    const later = applyCart(removed, { product: card('3'), to: 4 })
    expect(restoreItem(later, '2', { item: item('2', 1), index: 1 })).toEqual([item('1', 1), item('2', 1), item('3', 4)])
    // Товара до нажатия не было — после ошибки его и не остаётся.
    expect(restoreItem([item('9', 1), item('1', 1)], '9', undefined)).toEqual([item('1', 1)])
  })
})
