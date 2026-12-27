/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Title, canonical и Open Graph сразу в head для всех роботов.
  htmlLimitedBots: /.*/,
  transpilePackages: ['@bozor/shared'],
  distDir: process.env.NEXT_DIST_DIR || '.next',
  async rewrites() {
    return [{ source: '/api/v1/:path*', destination: `${process.env.API_URL || 'http://localhost:4000'}/api/v1/:path*` }]
  },
}

module.exports = nextConfig
