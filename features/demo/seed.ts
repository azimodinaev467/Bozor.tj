import { date } from '@/lib/format'
import { initialProducts } from '@/features/catalog/data'

// Временные демо-данные: заменяются ответами API на этапах 4-9.
export const ordersSeed = [
  { id: 1048, who: 'Фарангис Рахимова', item: initialProducts[0].name, sum: 699, day: date(-2), status: 'Доставлен', shop: 'Sound Lab' },
  { id: 1049, who: 'Рустам Саидов', item: initialProducts[0].name, sum: 699, day: date(-1), status: 'Новый', shop: 'Sound Lab' },
  { id: 1050, who: 'Мадина Каримова', item: initialProducts[1].name, sum: 549, day: date(-1), status: 'В пути', shop: 'Urban Store' },
]
export const storesSeed = [
  { name: 'Sound Lab', sold: 128, sum: 89400, due: date(16), late: false, blocked: false },
  { name: 'Urban Store', sold: 96, sum: 52800, due: date(9), late: false, blocked: false },
  { name: 'Тёплый дом', sold: 54, sum: 17900, due: date(-4), late: true, blocked: false },
]
export const reportsSeed = [
  { label: 'Не совпадает описание товара', target: 'Настольная лампа Forma', status: 'Открыта' },
  { label: 'Задержка доставки', target: 'Заказ №1048', status: 'Открыта' },
]
export const buyerNav = [
  ['Главная', 'home'],
  ['Каталог', 'grid'],
  ['Избранное', 'heart'],
  ['Корзина', 'cart'],
  ['Профиль', 'user'],
]
export const deskNav = [
  ['Главная', 'Главная'],
  ['Каталог', 'Каталог'],
  ['Избранное', 'Избранное'],
  ['Корзина', 'Корзина'],
  ['Чаты', 'Чаты'],
  ['Профиль', 'Профиль'],
]
export const panelNav: Record<string, string[][]> = {
  Продавец: [
    ['Обзор', 'home'],
    ['Товары', 'box'],
    ['Заказы', 'bag'],
    ['Чаты', 'chat'],
    ['Статистика', 'chart'],
    ['Подписка', 'card'],
  ],
  Администратор: [
    ['Обзор', 'home'],
    ['Заявки', 'shield'],
    ['Продавцы', 'box'],
    ['Покупатели', 'user'],
    ['Подписки', 'card'],
    ['Модерация', 'shield'],
    ['Заказы', 'bag'],
    ['Жалобы', 'chat'],
  ],
}
export const SUB_PRICE = 149
