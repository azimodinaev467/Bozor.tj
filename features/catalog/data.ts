export const categories = [
  ['Продукты', 'produkty'],
  ['Одежда', 'odezhda'],
  ['Техника', 'tehnika'],
  ['Спорт', 'sport'],
  ['Еда', 'eda'],
  ['Услуги', 'uslugi'],
  ['Для дома', 'dom'],
  ['Развлечения', 'razvlecheniya'],
  ['Цветы', 'cvety'],
]
export type Product = {
  id: number
  name: string
  brand: string
  category: string
  price: number
  old?: number
  image?: string
  rating: number
  reviews: number
  badge?: string
  shop: string
  description: string
  status?: string
}
export const initialProducts: Product[] = [
  {
    id: 1,
    name: 'Беспроводные наушники Studio Pro',
    brand: 'Studio',
    category: 'Техника',
    price: 699,
    old: 999,
    image: 'audio',
    rating: 4.9,
    reviews: 128,
    shop: 'Sound Lab',
    description: 'Мягкие амбушюры, активное шумоподавление и до 40 часов музыки без подзарядки.',
  },
  {
    id: 2,
    name: 'Кроссовки Urban Classic',
    brand: 'Urban',
    category: 'Одежда',
    price: 549,
    old: 699,
    image: 'shoes',
    rating: 4.8,
    reviews: 96,
    shop: 'Urban Store',
    description: 'Ретро-силуэт, мягкая замша и лёгкая подошва на каждый день.',
  },
  {
    id: 3,
    name: 'Настольная лампа Forma',
    brand: 'Forma',
    category: 'Для дома',
    price: 349,
    image: 'lamp',
    rating: 4.9,
    reviews: 54,
    badge: 'Новинка',
    shop: 'Тёплый дом',
    description: 'Мягкий рассеянный свет и лаконичная форма. Тёплый терракотовый оттенок.',
  },
  {
    id: 4,
    name: 'Городской рюкзак Rolltop',
    brand: 'Nord',
    category: 'Спорт',
    price: 429,
    old: 499,
    image: 'bag',
    rating: 4.7,
    reviews: 73,
    shop: 'Urban Store',
    description: 'Водоотталкивающая ткань, регулируемый объём и карман для ноутбука до 15 дюймов.',
  },
  {
    id: 5,
    name: 'Горный мёд, 500 г',
    brand: 'Памир',
    category: 'Продукты',
    price: 89,
    rating: 4.8,
    reviews: 39,
    badge: 'Новинка',
    shop: 'Фермерская лавка',
    description: 'Натуральный мёд с горных лугов Таджикистана. Банка 500 г.',
  },
  {
    id: 6,
    name: 'Букет «Нежность»',
    brand: 'Гули Сурх',
    category: 'Цветы',
    price: 149,
    old: 199,
    rating: 4.9,
    reviews: 61,
    shop: 'Цветочный дом',
    description: 'Букет из 15 кустовых роз и зелени. Доставка по Душанбе в день заказа.',
  },
  {
    id: 7,
    name: 'Плов с говядиной, порция',
    brand: 'Вкусный дом',
    category: 'Еда',
    price: 45,
    rating: 4.7,
    reviews: 210,
    badge: 'Новинка',
    shop: 'Вкусный дом',
    description: 'Домашний плов с говядиной и морковью. Порция 400 г, готовим в день заказа.',
  },
  {
    id: 8,
    name: 'Классический маникюр',
    brand: 'Beauty Room',
    category: 'Услуги',
    price: 120,
    old: 150,
    rating: 4.9,
    reviews: 87,
    shop: 'Beauty Room',
    description: 'Обработка и покрытие гель-лаком. Запись по времени, около 1,5 часа.',
  },
  {
    id: 9,
    name: 'Билет на концерт',
    brand: 'Навруз Холл',
    category: 'Развлечения',
    price: 80,
    rating: 4.6,
    reviews: 18,
    badge: 'Новинка',
    shop: 'Навруз Холл',
    description: 'Электронный билет на вечерний концерт. Места по выбору в зале.',
  },
]
