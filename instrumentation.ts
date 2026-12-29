// Выполняется один раз при запуске сервера сайта (next dev и next start).
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { installForwardedIp } = await import('./lib/server/forwarded-ip')
    installForwardedIp()
  }
}
