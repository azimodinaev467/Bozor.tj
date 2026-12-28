import webpush from 'web-push'

export interface PushTarget {
  endpoint: string
  p256dh: string
  auth: string
}
export interface PushSender {
  publicKey: string
  // 'gone' — подписка больше не действует, её надо удалить.
  send(target: PushTarget, message: { title: string; body: string; url: string }): Promise<'sent' | 'gone'>
}

export function createWebPushSender(vapid: { publicKey: string; privateKey: string; subject: string }): PushSender {
  return {
    publicKey: vapid.publicKey,
    async send({ endpoint, p256dh, auth }, message) {
      try {
        await webpush.sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify(message), {
          vapidDetails: vapid,
          TTL: 60 * 60,
          timeout: 10_000,
        })
        return 'sent'
      } catch (error) {
        const status = error instanceof webpush.WebPushError ? error.statusCode : 0
        if (status === 404 || status === 410) return 'gone'
        throw error
      }
    },
  }
}
