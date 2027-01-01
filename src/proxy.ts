import { NextResponse, type NextRequest } from 'next/server';

// Where payers' browsers submit transactions. Must cover the API's HORIZON_URL, or wallet payments fail.
const HORIZON = process.env.HORIZON_URL
  ? new URL(process.env.HORIZON_URL).origin
  : 'https://horizon.stellar.org';

const isDev = process.env.NODE_ENV === 'development';

function contentSecurityPolicy(nonce: string): string {
  return [
    "default-src 'none'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    `style-src 'self' ${isDev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    "img-src 'self' data:",
    "font-src 'self'",
    "manifest-src 'self'",
    // Practice wallets always use the public testnet and its faucet.
    `connect-src 'self' https://friendbot.stellar.org https://horizon-testnet.stellar.org ${HORIZON}${isDev ? ' ws:' : ''}`,
    "form-action 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    "frame-ancestors 'none'",
  ].join('; ');
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // A quick redirect for visitors with no session at all. The API makes the real decision on every call.
  if ((pathname === '/dashboard' || pathname.startsWith('/dashboard/')) && !request.cookies.has('sg_session')) {
    const login = new URL('/login', request.url);
    if (pathname !== '/dashboard') login.searchParams.set('next', pathname + search);
    return NextResponse.redirect(login);
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const policy = contentSecurityPolicy(nonce);
  const headers = new Headers(request.headers);
  headers.set('x-nonce', nonce);
  headers.set('Content-Security-Policy', policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', policy);
  if (pathname.startsWith('/pay/') || pathname.startsWith('/course/') || pathname.startsWith('/dashboard')) response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return response;
}

export const config = {
  matcher: ['/((?!api/|_next/static|_next/image|icon.svg|opengraph-image).*)'],
};
