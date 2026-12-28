import { NextResponse, type NextRequest } from 'next/server'

// Ранний редирект без обращения к API. Настоящая проверка — в layout и в API.
export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  if (!request.cookies.has('sid') && !request.cookies.has('__Host-sid')) {
    const login = new URL('/login', request.url)
    login.searchParams.set('next', pathname + search)
    return NextResponse.redirect(login)
  }
  const forwarded = new Headers(request.headers)
  forwarded.set('x-pathname', pathname + search)
  return NextResponse.next({ request: { headers: forwarded } })
}

export const config = {
  matcher: [
    '/profile/:path*',
    '/cart/:path*',
    '/favorites/:path*',
    '/checkout/:path*',
    '/pay/:path*',
    '/orders/:path*',
    '/chats/:path*',
    '/seller/:path*',
    '/admin/:path*',
  ],
}
