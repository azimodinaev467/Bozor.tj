// Возврат после входа только на свой сайт: «//evil.example», «/..//evil.example» и подобное отбрасывается.
export function safeNext(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/')) return '/'
  const base = 'http://internal.invalid'
  const url = new URL(value, base)
  // Путь, начинающийся с «//», браузер читает как адрес другого сайта.
  if (url.origin !== base || url.pathname.startsWith('//')) return '/'
  return `${url.pathname}${url.search}`
}
