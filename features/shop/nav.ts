export const buyerNav = [
  ['Главная', 'home', '/'],
  ['Каталог', 'grid', '/catalog'],
  ['Избранное', 'heart', '/favorites'],
  ['Корзина', 'cart', '/cart'],
  ['Профиль', 'user', '/profile'],
] as const

export const deskNav = [
  ['Главная', '/'],
  ['Каталог', '/catalog'],
  ['Избранное', '/favorites'],
  ['Корзина', '/cart'],
  ['Чаты', '/chats'],
  ['Профиль', '/profile'],
] as const

export const isPublic = (href: string) => href === '/' || href === '/catalog'

export const isCurrent = (pathname: string, href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href))
