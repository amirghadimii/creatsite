import { NextResponse } from 'next/server';
import { getPaymentGateway, getPlanById } from '@instasite/shared';
import { store } from '../../../../lib/store';
import { getAuthSession, getCorsHeaders } from '../../../../lib/auth';

export async function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

export async function POST(request: Request) {
  const corsHeaders = getCorsHeaders(request);
  const auth = getAuthSession(request);

  if (!auth) {
    return NextResponse.json(
      { error: 'احراز هویت الزامی است.' },
      { status: 401, headers: corsHeaders }
    );
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'فرمت داده‌های ارسالی نامعتبر است.' },
      { status: 400, headers: corsHeaders }
    );
  }

  const { orderId, callbackUrl: customCallbackUrl } = body || {};

  if (!orderId) {
    return NextResponse.json(
      { error: 'شناسه سفارش (orderId) الزامی است.' },
      { status: 400, headers: corsHeaders }
    );
  }

  // 1. Verify order existence
  const order = store.getOrderById(orderId);
  if (!order) {
    return NextResponse.json(
      { error: 'سفارش مورد نظر یافت نشد.' },
      { status: 404, headers: corsHeaders }
    );
  }

  // 2. Strict ownership check
  if (order.userId !== auth.user.id) {
    return NextResponse.json(
      { error: 'شما مالک این سفارش نیستید.' },
      { status: 403, headers: corsHeaders }
    );
  }

  // 3. Status check
  if (order.status !== 'pending_payment') {
    return NextResponse.json(
      {
        error: 'ORDER_NOT_PAYABLE',
        message: `سفارش در وضعیت '${order.status}' است و امکان پرداخت مجدد ندارد.`,
      },
      { status: 400, headers: corsHeaders }
    );
  }

  // 4. Determine callback URL
  const defaultCallback = new URL('/api/billing/callback', request.url).toString();
  const callbackUrl = customCallbackUrl || defaultCallback;

  // 5. Initialize gateway and create payment
  try {
    const gateway = getPaymentGateway();
    const plan = getPlanById(order.planId);
    const description = `خرید ${plan?.name || order.planId} برای سایت ${order.projectId}`;

    const paymentResult = await gateway.createPayment({
      orderId: order.id,
      amountToman: order.amountToman,
      description,
      callbackUrl,
      userPhone: auth.user.phone,
    });

    // Update order with gateway authority & gateway id
    store.updateOrder(order.id, {
      gateway: gateway.id,
      gatewayAuthority: paymentResult.authority,
    });

    return NextResponse.json(
      {
        paymentUrl: paymentResult.paymentUrl,
        authority: paymentResult.authority,
        orderId: order.id,
        amountToman: order.amountToman,
      },
      { status: 200, headers: corsHeaders }
    );
  } catch (err: any) {
    const message = err?.message || 'payment gateway not configured';
    return NextResponse.json(
      {
        error: 'GATEWAY_ERROR',
        message,
      },
      { status: 503, headers: corsHeaders }
    );
  }
}
