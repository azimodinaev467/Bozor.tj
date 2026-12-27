export const money = (n: number) => `${n.toLocaleString('ru-RU')} смн`
export const date = (days = 0) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toLocaleDateString('ru-RU')
}
export const discountOf = (price: number, oldPrice: number) => Math.round((1 - price / oldPrice) * 100)
