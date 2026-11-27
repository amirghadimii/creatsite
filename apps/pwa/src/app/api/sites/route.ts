import { NextResponse } from 'next/server';
import { store } from '../../../lib/store';
import { getAuthSession, getCorsHeaders } from '../../../lib/auth';

export async function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

export async function GET(request: Request) {
  const corsHeaders = getCorsHeaders(request);
  const auth = getAuthSession(request);

  if (!auth) {
    return NextResponse.json(
      { error: 'احراز هویت الزامی است. لطفاً وارد حساب خود شوید.' },
      { status: 401, headers: corsHeaders }
    );
  }

  const sites = store.getAllProjects(auth.user.id);

  return NextResponse.json(
    { sites },
    { status: 200, headers: corsHeaders }
  );
}
