import { NextResponse } from 'next/server';
import { store } from '../../../../lib/store';
import { getCorsHeaders } from '../../../../lib/auth';
import {
  normalizeIranianMobile,
  normalizePersianNumbers,
  generateOtpCode,
  hashOtpCode,
  getSmsSender,
  logger,
} from '@instasite/shared';

export async function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

export async function POST(request: Request) {
  const corsHeaders = getCorsHeaders(request);
  try {
    const body = await request.json();
    const rawPhone = body?.phone;
    const rawCode = body?.code;

    const normalizedPhone = normalizeIranianMobile(rawPhone);
    if (!normalizedPhone) {
      return NextResponse.json(
        { error: 'شماره موبایل وارد شده معتبر نیست. لطفاً یک شماره موبایل معتبر ایران (مانند ۰۹۱۲۳۴۵۶۷۸۹) وارد کنید.' },
        { status: 400, headers: corsHeaders }
      );
    }

    // 1. If no code provided -> REQUEST OTP
    if (rawCode === undefined || rawCode === null || String(rawCode).trim() === '') {
      // Check per-number rate limit (60s cooldown)
      if (store.isOtpRateLimited(normalizedPhone, 60)) {
        return NextResponse.json(
          { error: 'درخواست‌های مکرر. لطفاً ۶۰ ثانیه تا ارسال مجدد کد صبر کنید.', retryAfter: 60 },
          { status: 429, headers: corsHeaders }
        );
      }

      // Generate 6-digit code & save hashed to DB with 2-minute expiry
      const code = generateOtpCode();
      store.createOtp(normalizedPhone, code, 2 * 60 * 1000);

      // Pluggable SMS sending
      const smsSender = getSmsSender();
      try {
        await smsSender.sendOtp(normalizedPhone, code);
      } catch (err: any) {
        logger.error('auth', err.message || 'Failed to send OTP SMS', err, { phone: normalizedPhone });
        return NextResponse.json(
          { error: err.message || 'خطا در ارسال پیامک' },
          { status: 500, headers: corsHeaders }
        );
      }

      return NextResponse.json(
        {
          success: true,
          message: 'کد تایید ۶ رقمی ارسال شد.',
          expiresInSeconds: 120,
        },
        { status: 200, headers: corsHeaders }
      );
    }

    // 2. If code provided -> VERIFY OTP
    const cleanCode = normalizePersianNumbers(String(rawCode)).replace(/\D/g, '').trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      return NextResponse.json(
        { error: 'کد تایید باید ۶ رقم باشد.' },
        { status: 400, headers: corsHeaders }
      );
    }

    const activeOtp = store.getLatestActiveOtp(normalizedPhone);
    if (!activeOtp) {
      return NextResponse.json(
        { error: 'کد تایید منقضی شده است یا وجود ندارد. لطفاً مجدداً درخواست دهید.' },
        { status: 400, headers: corsHeaders }
      );
    }

    if (activeOtp.attempts >= 5) {
      return NextResponse.json(
        { error: 'تعداد تلاش‌های ناموفق بیش از حد مجاز است (۵ بار). لطفاً مجدداً کد درخواست کنید.' },
        { status: 429, headers: corsHeaders }
      );
    }

    const expectedHash = hashOtpCode(cleanCode, normalizedPhone);
    if (expectedHash !== activeOtp.codeHash) {
      const attempts = store.incrementOtpAttempts(activeOtp.id);
      const remaining = Math.max(0, 5 - attempts);
      return NextResponse.json(
        {
          error: 'کد تایید وارد شده نادرست است.',
          remainingAttempts: remaining,
        },
        { status: 400, headers: corsHeaders }
      );
    }

    // Success: consume OTP, find/create user, create session
    store.markOtpConsumed(activeOtp.id);
    const user = store.findOrCreateUserByPhone(normalizedPhone);
    const { rawToken } = store.createSession(user.id);

    const response = NextResponse.json(
      {
        success: true,
        token: rawToken,
        user: {
          id: user.id,
          phone: user.phone,
        },
      },
      { status: 200, headers: corsHeaders }
    );

    // Set HTTP-only session cookie for web clients
    response.cookies.set('session_token', rawToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 30 * 24 * 60 * 60, // 30 days
    });

    return response;
  } catch (err: any) {
    logger.error('auth', err.message || 'OTP processing exception', err);
    return NextResponse.json(
      { error: err.message || 'خطای پردازش احراز هویت' },
      { status: 500, headers: corsHeaders }
    );
  }
}
