import { NextRequest, NextResponse } from 'next/server';

export function middleware(request: NextRequest) {
  const host = request.headers.get('host') || '';
  const url = request.nextUrl.clone();
  const baseDomain = (process.env.BASE_DOMAIN || 'pwacreat.ir').toLowerCase();

  let subdomain = '';

  // 1. Explicit query parameter override (useful for local development & testing)
  const querySlug =
    url.searchParams.get('subdomain') ||
    url.searchParams.get('slug') ||
    url.searchParams.get('handle');

  if (querySlug) {
    subdomain = querySlug.trim().toLowerCase();
  } else {
    // 2. Extract from Host header
    const cleanHost = host.split(':')[0].toLowerCase();

    if (cleanHost.endsWith(`.${baseDomain}`)) {
      subdomain = cleanHost.slice(0, -(baseDomain.length + 1));
    } else if (cleanHost.endsWith('.appwebino.ir')) {
      subdomain = cleanHost.slice(0, -'.appwebino.ir'.length);
    } else if (cleanHost.endsWith('.localhost')) {
      subdomain = cleanHost.slice(0, -'.localhost'.length);
    }
  }

  // Rewrite request with resolved subdomain header (empty if unknown/none)
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-instasite-subdomain', subdomain);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
  response.headers.set('x-instasite-subdomain', subdomain);
  return response;
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|fonts|storage).*)'],
};
