/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Title, canonical и Open Graph сразу в head для всех роботов.
  htmlLimitedBots: /.*/,
  // Сколько секунд браузер держит уже загруженную страницу и не спрашивает сервер снова:
  // открытую — 30, загруженную заранее из меню — 60.
  experimental: {
    staleTimes: { dynamic: 30, static: 60 },
    // Видео жалобы идёт к API через сайт: 30 секунд по умолчанию на медленной сети не хватит.
    proxyTimeout: 15 * 60_000,
    // Иначе сайт молча обрезает всё, что длиннее 10 МБ: видео и фото не доходят до API.
    // На боевом сервере /api/ лучше отдавать API напрямую из nginx, минуя сайт.
    middlewareClientMaxBodySize: '80mb',
  },
  transpilePackages: ['@bozor/shared'],
  distDir: process.env.NEXT_DIST_DIR || '.next',
  async rewrites() {
    return [{ source: '/api/v1/:path*', destination: `${process.env.API_URL || 'http://localhost:4000'}/api/v1/:path*` }]
  },
}

module.exports = nextConfig
