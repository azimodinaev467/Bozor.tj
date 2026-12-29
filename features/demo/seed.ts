import { date } from '@/lib/format'

// Временные демо-данные админки: заменяются ответами API на этапе 9.
export const ordersSeed = [
  { id: 1048, who: 'Фарангис Рахимова', item: 'Наушники', sum: 699, day: date(-2), status: 'Доставлен', shop: 'Sound Lab' },
  { id: 1049, who: 'Рустам Саидов', item: 'Наушники', sum: 699, day: date(-1), status: 'Новый', shop: 'Sound Lab' },
  { id: 1050, who: 'Мадина Каримова', item: 'Кроссовки', sum: 549, day: date(-1), status: 'В пути', shop: 'Urban Store' },
]
export const storesSeed = [
  { name: 'Sound Lab', sold: 128, sum: 89400, due: date(16), late: false, blocked: false },
  { name: 'Urban Store', sold: 96, sum: 52800, due: date(9), late: false, blocked: false },
  { name: 'Тёплый дом', sold: 54, sum: 17900, due: date(-4), late: true, blocked: false },
]
export const reportsSeed = [
  { label: 'Не совпадает описание товара', target: 'Настольная лампа', status: 'Открыта' },
  { label: 'Задержка доставки', target: 'Заказ №1048', status: 'Открыта' },
]
export const panelNav: Record<'Продавец' | 'Администратор', [string, string][]> = {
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
    ['Подписки', 'card'],
    ['Продавцы', 'box'],
    ['Покупатели', 'user'],
    ['Заказы', 'bag'],
    ['Жалобы', 'chat'],
    ['Отзывы', 'star'],
    ['Выплаты', 'card'],
    ['Поддержка', 'bell'],
    ['Журнал', 'shield'],
  ],
}
export const SUB_PRICE = 149
