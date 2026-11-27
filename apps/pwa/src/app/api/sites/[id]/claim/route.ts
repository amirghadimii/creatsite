import { NextResponse } from 'next/server';
import { store } from '../../../../../lib/store';
import { getAuthSession, getCorsHeaders } from '../../../../../lib/auth';

export async function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const corsHeaders = getCorsHeaders(request);
  const { id } = await params;
  const auth = getAuthSession(request);

  if (!auth) {
    return NextResponse.json(
      { error: 'احراز هویت الزامی است. لطفاً ابتدا وارد حساب کاربری خود شوید.' },
      { status: 401, headers: corsHeaders }
    );
  }

  const cleanTarget = String(id)
    .replace(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\//, '')
    .replace(/[@/]/g, '')
    .trim()
    .toLowerCase();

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
}
