// Подписка этого устройства в браузере. Без запросов к нашему API: нужна и при выходе из аккаунта.
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

export async function currentSubscription() {
  if (!pushSupported()) return null
  const registration = await navigator.serviceWorker.getRegistration()
  return (await registration?.pushManager.getSubscription()) ?? null
}

export async function subscribeDevice(publicKey: string) {
  await navigator.serviceWorker.register('/sw.js')
  const registration = await navigator.serviceWorker.ready
  const options = { userVisibleOnly: true, applicationServerKey: publicKey }
  return registration.pushManager.subscribe(options).catch(async (error: unknown) => {
    // Старая подписка с другим ключом сервера мешает новой.
    const old = await registration.pushManager.getSubscription()
    if (!old) throw error
    await old.unsubscribe()
    return registration.pushManager.subscribe(options)
  })
}

export async function forgetDevice() {
  await (await currentSubscription())?.unsubscribe()
}
