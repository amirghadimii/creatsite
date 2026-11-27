import { NextResponse } from 'next/server';
import { logger } from '@instasite/shared';
import { getCorsHeaders } from '../../../../../../lib/auth';
import { verifyAdminSession } from '../../../../../../lib/admin-auth';
import { fulfillPaidOrder } from '../../../../../../lib/fulfillment';

export async function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const corsHeaders = getCorsHeaders(request);
  const adminAuth = verifyAdminSession(request);

  if (!adminAuth.authorized || !adminAuth.user) {
    return NextResponse.json(
      { error: adminAuth.error, code: adminAuth.status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN' },
      { status: adminAuth.status, headers: corsHeaders }
    );
  }

  const { id } = await params;

  try {
    // Uses the EXACT SAME verified-payment path as the gateway callback
    const result = fulfillPaidOrder({
      orderId: id,
      source: 'admin-manual',
      adminUserId: adminAuth.user.id,
    });

    return NextResponse.json(
      {
        success: true,
        message: result.idempotent
          ? 'این سفارش قبلاً پرداخت شده و اشتراک آن فعال است.'
          : 'پرداخت با موفقیت توسط مدیر تأیید و اشتراک سایت فعال گردید.',
        order: result.order,
        entitlement: result.entitlement,
        idempotent: result.idempotent,
      },
      { status: 200, headers: corsHeaders }
    );
  } catch (err: any) {
    const isNotFound = err.message && err.message.includes('یافت نشد');
    if (!isNotFound) {
      logger.error('admin', err.message || 'Error marking order as paid', err, { orderId: id });
    }
    return NextResponse.json(
      { error: err.message || 'خطا در ثبت پرداخت سفارش.' },
      { status: isNotFound ? 404 : 500, headers: corsHeaders }
    );
  }
}
