/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return [
      { source: '/admin/:path*', destination: '/' },
      { source: '/seller/:path*', destination: '/' },
    ]
  },
}

module.exports = nextConfig
