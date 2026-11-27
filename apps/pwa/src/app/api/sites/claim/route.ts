import { NextResponse } from 'next/server';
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
      { error: 'احراز هویت الزامی است. لطفاً ابتدا وارد حساب کاربری خود شوید.' },
      { status: 401, headers: corsHeaders }
    );
  }

  try {
    const body = await request.json();
    const rawTarget = body?.handle || body?.projectId || body?.id || '';
    const cleanTarget = String(rawTarget)
      .replace(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\//, '')
      .replace(/[@/]/g, '')
      .trim()
      .toLowerCase();

    if (!cleanTarget) {
      return NextResponse.json(
        { error: 'لطفاً آی‌دی یا شناسه سایت مورد نظر را وارد کنید.' },
        { status: 400, headers: corsHeaders }
      );
    }

    const linked = store.linkProjectToOwner(cleanTarget, auth.user.id);
    if (!linked) {
      return NextResponse.json(
        { error: `سایت "${cleanTarget}" یافت نشد.` },
        { status: 404, headers: corsHeaders }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: `مالکیت سایت "${linked.business.name}" با موفقیت به شما اختصاص یافت.`,
        site: linked,
      },
      { status: 200, headers: corsHeaders }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'خطا در ثبت مالکیت سایت' },
      { status: 500, headers: corsHeaders }
    );
  }
}
