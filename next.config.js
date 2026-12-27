/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  distDir: process.env.NEXT_DIST_DIR || '.next',
  async rewrites() {
    return [
      { source: '/admin/:path*', destination: '/' },
      { source: '/seller/:path*', destination: '/' },
    ]
  },
}

module.exports = nextConfig
