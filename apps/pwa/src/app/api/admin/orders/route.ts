import { NextResponse } from 'next/server';
import { store } from '../../../../lib/store';
import { getCorsHeaders } from '../../../../lib/auth';
import { verifyAdminSession } from '../../../../lib/admin-auth';
import { OrderStatus } from '@instasite/shared';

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

  const page = isNaN(pageParam) ? 1 : pageParam;
  const pageSize = isNaN(pageSizeParam) ? 20 : pageSizeParam;

  const validStatuses = ['pending_payment', 'paid', 'failed', 'expired'];
  let status: OrderStatus | 'all' = 'all';
  if (statusParam && validStatuses.includes(statusParam)) {
    status = statusParam as OrderStatus;
  }

  const result = store.listAdminOrders({
    page,
    pageSize,
    status,
  });

  return NextResponse.json(
    {
      success: true,
      orders: result.items,
      pagination: result.pagination,
    },
    { status: 200, headers: corsHeaders }
  );
}
