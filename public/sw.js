/* global self, URL */
// Service worker только для push-уведомлений: страницы он не кэширует.
self.addEventListener('push', (event) => {
  const data = event.data ? event.data.json() : {}
  event.waitUntil(
    self.registration.showNotification(data.title || 'Bozor.tj', {
      body: data.body,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      // Кнопка в уведомлении; где кнопки не поддерживаются (iPhone), всё есть на самой странице.
      actions: data.action ? [{ action: 'open', title: data.action.title }] : [],
      data: { url: data.url || '/', actionUrl: data.action?.url },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const { url: page, actionUrl } = event.notification.data || {}
  const url = new URL((event.action && actionUrl) || page || '/', self.location.origin)
  // Открываем только свой сайт.
  if (url.origin !== self.location.origin) return
  event.waitUntil(
    (async () => {
      const [open] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      if (!open) return self.clients.openWindow(url.href)
      await open.focus()
      return open.navigate(url.href).catch(() => self.clients.openWindow(url.href))
    })(),
  )
})
