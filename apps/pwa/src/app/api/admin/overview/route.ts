import { NextResponse } from 'next/server';
import { store } from '../../../../lib/store';
import { getCorsHeaders } from '../../../../lib/auth';
import { verifyAdminSession } from '../../../../lib/admin-auth';

export async function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

export async function GET(request: Request) {
  const corsHeaders = getCorsHeaders(request);
  const adminAuth = verifyAdminSession(request);

  if (!adminAuth.authorized) {
    return NextResponse.json(
      { error: adminAuth.error, code: adminAuth.status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN' },
      { status: adminAuth.status, headers: corsHeaders }
    );
  }

  const overview = store.getAdminOverview();

  return NextResponse.json(
    {
      success: true,
      ...overview,
    },
    { status: 200, headers: corsHeaders }
  );
}
