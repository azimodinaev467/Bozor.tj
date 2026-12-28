/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Title, canonical и Open Graph сразу в head для всех роботов.
  htmlLimitedBots: /.*/,
  // Сколько секунд браузер держит уже загруженную страницу и не спрашивает сервер снова:
  // открытую — 30, загруженную заранее из меню — 60.
  experimental: { staleTimes: { dynamic: 30, static: 60 } },
  transpilePackages: ['@bozor/shared'],
  distDir: process.env.NEXT_DIST_DIR || '.next',
  async rewrites() {
    return [{ source: '/api/v1/:path*', destination: `${process.env.API_URL || 'http://localhost:4000'}/api/v1/:path*` }]
  },
}

module.exports = nextConfig
