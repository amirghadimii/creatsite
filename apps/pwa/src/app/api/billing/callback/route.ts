import { NextResponse } from 'next/server';
import { getPaymentGateway, logger } from '@instasite/shared';
import { store } from '../../../../lib/store';
import { getCorsHeaders } from '../../../../lib/auth';
import { fulfillPaidOrder } from '../../../../lib/fulfillment';

export async function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

async function handleCallback(request: Request) {
  const corsHeaders = getCorsHeaders(request);
  const url = new URL(request.url);

  // Extract params from query string
  const callbackParams: Record<string, string> = {};
  for (const [key, val] of url.searchParams.entries()) {
    callbackParams[key] = val;
  }

  // If POST, also merge body params if available
  if (request.method === 'POST') {
    try {
      const contentType = request.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const body = await request.json();
        if (body && typeof body === 'object') {
          for (const [k, v] of Object.entries(body)) {
            if (typeof v === 'string' || typeof v === 'number') {
              callbackParams[k] = v.toString();
            }
          }
        }
      } else if (contentType.includes('application/x-www-form-urlencoded')) {
        const formData = await request.formData();
        for (const [k, v] of formData.entries()) {
          if (typeof v === 'string') {
            callbackParams[k] = v;
          }
        }
      }
    } catch {
      // ignore parse errors
    }
  }

  const wantsJson =
    url.searchParams.get('format') === 'json' ||
    request.headers.get('accept')?.includes('application/json');

  const authority =
    callbackParams.authority ||
    callbackParams.Authority ||
    callbackParams.trackId ||
    callbackParams.id;

  const respond = (status: 'success' | 'failed', payload: {
    message: string;
    orderId?: string;
    siteId?: string;
    error?: string;
    idempotent?: boolean;
    entitlement?: any;
    order?: any;
  }, httpStatus: number = 200) => {
    if (wantsJson) {
      return NextResponse.json(
        {
          success: status === 'success',
          ...payload,
        },
        { status: httpStatus, headers: corsHeaders }
      );
    }

    const redirectUrl = new URL('/billing/result', request.url);
    redirectUrl.searchParams.set('status', status);
    if (payload.orderId) redirectUrl.searchParams.set('orderId', payload.orderId);
    if (payload.siteId) redirectUrl.searchParams.set('siteId', payload.siteId);
    if (payload.error) redirectUrl.searchParams.set('error', payload.error);

    return NextResponse.redirect(redirectUrl.toString(), {
      status: 302,
      headers: corsHeaders,
    });
  };

  // 1. Authority presence check
  if (!authority) {
    return respond('failed', {
      message: 'شناسه پیگیری پرداخت (authority) ارائه نشده است.',
      error: 'AUTHORITY_MISSING',
    }, 400);
  }

  // 2. Find order by authority
  const order = store.getOrderByAuthority(authority);
  if (!order) {
    return respond('failed', {
      message: 'سفارشی مرتبط با این شناسه پرداخت یافت نشد.',
      error: 'ORDER_NOT_FOUND',
    }, 404);
  }

  // 3. Idempotency Check:
  // "Callbacks are idempotent (a replayed callback does not double-activate)."
  if (order.status === 'paid') {
    const existingEntitlement = store.getEntitlementByOrderId(order.id);
    return respond('success', {
      message: 'این پرداخت قبلاً با موفقیت تأیید و اشتراک فعال شده است.',
      orderId: order.id,
      siteId: order.projectId,
      idempotent: true,
      order,
      entitlement: existingEntitlement,
    }, 200);
  }

  // 4. Verify payment via gateway
  try {
    const gateway = getPaymentGateway(order.gateway || undefined);
    const verifyResult = await gateway.verifyPayment({
      authority,
      amountToman: order.amountToman,
      gatewayCallbackParams: callbackParams,
    });

    if (!verifyResult.success) {
      logger.warn('billing', `Gateway payment verification rejected for order ${order.id}: ${verifyResult.error}`);
      store.updateOrder(order.id, {
        status: 'failed',
        errorMessage: verifyResult.error || 'Payment rejected by gateway',
      });

      return respond('failed', {
        message: verifyResult.error || 'پرداخت توسط درگاه بانکی تأیید نشد.',
        error: verifyResult.error || 'VERIFICATION_FAILED',
        orderId: order.id,
        siteId: order.projectId,
      }, 400);
    }

    // 5. Strict Amount Verification:
    // "The callback amount is always re-checked against the order — a tampered or mismatched amount never activates an entitlement."
    if (
      verifyResult.verifiedAmountToman !== undefined &&
      verifyResult.verifiedAmountToman !== order.amountToman
    ) {
      logger.error('billing', `Amount mismatch for order ${order.id}: expected ${order.amountToman} Toman, got ${verifyResult.verifiedAmountToman}`);
      store.updateOrder(order.id, {
        status: 'failed',
        errorMessage: `Amount mismatch: expected ${order.amountToman} Toman, got ${verifyResult.verifiedAmountToman}`,
      });

      return respond('failed', {
        message: 'مبلغ پرداخت شده با مبلغ سفارش مطابقت ندارد (پرداخت مشکوک یا دستکاری‌شده).',
        error: 'AMOUNT_MISMATCH',
        orderId: order.id,
        siteId: order.projectId,
      }, 400);
    }

    // 6. Verified: Fulfill order via unified payment fulfillment path
    const { order: updatedOrder, entitlement, idempotent } = fulfillPaidOrder({
      orderId: order.id,
      source: 'gateway-callback',
      refId: verifyResult.refId || `ref_${Date.now()}`,
    });

    return respond('success', {
      message: 'پرداخت با موفقیت تأیید شد و اشتراک سایت فعال گردید.',
      orderId: order.id,
      siteId: order.projectId,
      idempotent,
      order: updatedOrder,
      entitlement,
    }, 200);
  } catch (err: any) {
    logger.error('billing', err?.message || 'Gateway verification exception', err, { orderId: order.id });
    store.updateOrder(order.id, {
      status: 'failed',
      errorMessage: err?.message || 'Gateway verification exception',
    });

    return respond('failed', {
      message: err?.message || 'خطا در ارتباط با درگاه پرداخت.',
      error: err?.message || 'GATEWAY_ERROR',
      orderId: order.id,
      siteId: order.projectId,
    }, 500);
  }
}

export async function GET(request: Request) {
  return handleCallback(request);
}

export async function POST(request: Request) {
  return handleCallback(request);
}
