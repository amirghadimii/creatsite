import { NextResponse } from 'next/server';
import { store } from '../../../../lib/store';
import { getAuthSession, getCorsHeaders } from '../../../../lib/auth';

export async function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

export async function GET(request: Request) {
  const corsHeaders = getCorsHeaders(request);
  const auth = getAuthSession(request);

  if (!auth) {
    return NextResponse.json(
      { authenticated: false },
      { status: 200, headers: corsHeaders }
    );
  }

  return NextResponse.json(
    {
      authenticated: true,
      user: {
        id: auth.user.id,
        phone: auth.user.phone,
      },
    },
    { status: 200, headers: corsHeaders }
  );
}

export async function DELETE(request: Request) {
  const corsHeaders = getCorsHeaders(request);
  // Extract token to delete
  let token: string | null = null;
  const authHeader = request.headers.get('authorization') || request.headers.get('Authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7).trim();
  }
  if (!token) {
    const cookieHeader = request.headers.get('cookie') || '';
    const match = cookieHeader.match(/(?:^|;\s*)session_token=([^;]+)/);
    if (match && match[1]) {
      token = decodeURIComponent(match[1]).trim();
    }
  }

  if (token) {
    store.deleteSession(token);
  }

  const response = NextResponse.json(
    { success: true, message: 'با موفقیت خارج شدید.' },
    { status: 200, headers: corsHeaders }
  );

  response.cookies.delete('session_token');
  return response;
}
