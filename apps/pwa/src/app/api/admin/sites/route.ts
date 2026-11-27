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

  const url = new URL(request.url);
  const pageParam = parseInt(url.searchParams.get('page') || '1', 10);
  const pageSizeParam = parseInt(url.searchParams.get('pageSize') || '20', 10);
  const statusParam = url.searchParams.get('status');
  const handleParam = url.searchParams.get('handle') || undefined;

  const page = isNaN(pageParam) ? 1 : pageParam;
  const pageSize = isNaN(pageSizeParam) ? 20 : pageSizeParam;

  let status: 'draft' | 'live' | 'all' = 'all';
  if (statusParam === 'draft' || statusParam === 'live') {
    status = statusParam;
  }

  const result = store.listAdminSites({
    page,
    pageSize,
    status,
    handle: handleParam,
  });

  return NextResponse.json(
    {
      success: true,
      sites: result.items,
      pagination: result.pagination,
    },
    { status: 200, headers: corsHeaders }
  );
}
