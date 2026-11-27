import { NextResponse } from 'next/server';
import { getPlanById } from '@instasite/shared';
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
      { error: 'احراز هویت الزامی است.' },
      { status: 401, headers: corsHeaders }
    );
  }

  const orders = store.listOrdersForUser(auth.user.id);
  return NextResponse.json({ orders }, { status: 200, headers: corsHeaders });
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

  const { projectId, planId } = body || {};

  if (!projectId || !planId) {
    return NextResponse.json(
      { error: 'شناسه سایت (projectId) و شناسه پلن (planId) الزامی هستند.' },
      { status: 400, headers: corsHeaders }
    );
  }

  // 1. Verify site existence
  const project = store.getProject(projectId);
  if (!project) {
    return NextResponse.json(
      { error: 'سایت مورد نظر یافت نشد.' },
      { status: 404, headers: corsHeaders }
    );
  }

  // 2. Strict site ownership check
  if (project.ownerUserId !== auth.user.id) {
    return NextResponse.json(
      { error: 'شما مالک این وب‌سایت نیستید و امکان ثبت سفارش برای آن را ندارید.' },
      { status: 403, headers: corsHeaders }
    );
  }

  // 3. Verify plan exists
  const plan = getPlanById(planId);
  if (!plan) {
    return NextResponse.json(
      { error: `پلن انتخابی '${planId}' یافت نشد.` },
      { status: 404, headers: corsHeaders }
    );
  }

  // 4. Check purchasable flag & price from config
  if (!plan.purchasable || plan.priceToman === null || plan.priceToman <= 0) {
    return NextResponse.json(
      {
        error: 'PLAN_NOT_PURCHASABLE',
        message: plan.reasonNotPurchasable || 'پلن انتخابی در حال حاضر قابل خریداری نیست (قیمت در پیکربندی تنظیم نشده است).',
      },
      { status: 400, headers: corsHeaders }
    );
  }

  // 5. Create order with locked-in amount from config at order creation time
  const orderId = `ord_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString(); // 30 mins TTL

  const order = store.createOrder({
    id: orderId,
    userId: auth.user.id,
    projectId: project.projectId,
    planId: plan.id,
    amountToman: plan.priceToman,
    status: 'pending_payment',
    gateway: null,
    gatewayAuthority: null,
    gatewayRefId: null,
    errorMessage: null,
    paidAt: null,
    expiresAt,
  });

  return NextResponse.json({ order }, { status: 201, headers: corsHeaders });
}
