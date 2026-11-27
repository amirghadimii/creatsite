import crypto from 'node:crypto';

export interface Env {
  DB: D1Database;
  BASE_DOMAIN?: string;
  PLANS_CONFIG?: string;
  OTP_SECRET_SALT?: string;
  SESSION_SECRET_SALT?: string;
}

// -------------------------------------------------------------
// Utility & Normalization Helpers
// -------------------------------------------------------------
function normalizePersianNumbers(text: string): string {
  if (!text) return '';
  const persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  let result = text;
  for (let i = 0; i < 10; i++) {
    result = result.replaceAll(persianDigits[i], String(i));
    result = result.replaceAll(arabicDigits[i], String(i));
  }
  return result;
}

function normalizeIranianMobile(input: string | null | undefined): string | null {
  if (!input || typeof input !== 'string') return null;
  const converted = normalizePersianNumbers(input.trim());
  let cleaned = converted.replace(/[^\d+]/g, '');

  if (cleaned.startsWith('+98')) {
    cleaned = '0' + cleaned.slice(3);
  } else if (cleaned.startsWith('0098')) {
    cleaned = '0' + cleaned.slice(4);
  } else if (cleaned.startsWith('98') && cleaned.length === 12) {
    cleaned = '0' + cleaned.slice(2);
  } else if (cleaned.startsWith('9') && cleaned.length === 10) {
    cleaned = '0' + cleaned;
  }

  if (/^09\d{9}$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}

// -------------------------------------------------------------
// Cryptographic Helpers (Session & OTP)
// -------------------------------------------------------------
function hashSecret(secret: string, salt: string = 'instasite_generic_salt'): string {
  return crypto.createHash('sha256').update(`${salt}:${secret}`).digest('hex');
}

function hashOtpCode(code: string, phone: string, salt: string = 'instasite_otp_salt_v1'): string {
  return hashSecret(code, `${salt}:${phone}`);
}

function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

function hashSessionToken(token: string, salt: string = 'instasite_session_salt_v1'): string {
  return hashSecret(token, salt);
}

// -------------------------------------------------------------
// CORS Response Helpers
// -------------------------------------------------------------
function getCorsHeaders(request: Request): HeadersInit {
  const origin = request.headers.get('origin') || '*';
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Internal-Secret, x-fallback-to-cache',
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Max-Age': '86400',
  };
}

function jsonResponse(data: any, status: number = 200, request?: Request): Response {
  const headers = new Headers(request ? getCorsHeaders(request) : { 'Access-Control-Allow-Origin': '*' });
  headers.set('Content-Type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(data), { status, headers });
}

// -------------------------------------------------------------
// Plan Definitions
// -------------------------------------------------------------
const BASE_PLANS = [
  {
    id: 'starter',
    name: 'پلن پایه (Starter)',
    description: 'راه‌اندازی سریع وب‌سایت PWA روی زیردامنه اختصاصی pwacreat.ir',
    priceToman: 0,
    purchasable: true,
    features: [
      'ساب‌دامین رایگان pwacreat.ir',
      'طراحی PWA استاندارد و هماهنگ با موبایل',
      'اتصال مستقیم به محتوای اینستاگرام',
      'پشتیبانی از قالب‌های پایه',
    ],
  },
  {
    id: 'pro',
    name: 'پلن حرفه‌ای (Pro)',
    description: 'اتصال دامنه اختصاصی، حذف نشان و بهینه‌سازی فنی سئو برای رشد کسب‌وکار',
    priceToman: 490000,
    purchasable: true,
    features: [
      'اتصال دامنه اختصاصی (ir. یا com.)',
      'حذف نشان تبلیغاتی اینستاسایت',
      'صدور گواهی امنیتی SSL رایگان',
      'بهینه‌سازی فنی سئو و متاتگ‌های Schema.org',
      'ثبت فرم‌های مشاوره و لید اختصاصی',
    ],
  },
  {
    id: 'business',
    name: 'پلن تجاری (Business)',
    description: 'امکانات سازمانی، پشتیبانی چندسایته، طراحی پیشرفته با هوش مصنوعی و اولویت بالا',
    priceToman: 1200000,
    purchasable: true,
    features: [
      'تمام امکانات پلن حرفه‌ای',
      'طراحی کامل و ادیتوریال اختصاصی',
      'پشتیبانی تلفنی و تلگرامی ۲۴/۷',
      'اتصال چند دامنه هم‌زمان و ریدایرکت خودکار',
    ],
  },
];

// -------------------------------------------------------------
// Main Worker Handler
// -------------------------------------------------------------
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // 1. CORS Preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: getCorsHeaders(request),
      });
    }

    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';
    const method = request.method.toUpperCase();

    const otpSalt = env.OTP_SECRET_SALT || 'instasite_otp_salt_v1';
    const sessionSalt = env.SESSION_SECRET_SALT || 'instasite_session_salt_v1';

    // Helper: authenticate bearer or cookie token
    async function getAuthUser(): Promise<{ id: string; phone: string; token: string } | null> {
      let rawToken: string | null = null;
      const authHeader = request.headers.get('authorization') || request.headers.get('Authorization');
      if (authHeader && authHeader.startsWith('Bearer ')) {
        rawToken = authHeader.substring(7).trim();
      }
      if (!rawToken) {
        const cookieHeader = request.headers.get('cookie') || '';
        const match = cookieHeader.match(/(?:^|;\s*)session_token=([^;]+)/);
        if (match && match[1]) {
          rawToken = decodeURIComponent(match[1]).trim();
        }
      }
      if (!rawToken) return null;

      const tokenHash = hashSessionToken(rawToken, sessionSalt);
      const row = await env.DB.prepare(
        `SELECT s.id as session_id, s.expires_at, u.id as user_id, u.phone 
         FROM sessions s 
         JOIN users u ON s.user_id = u.id 
         WHERE s.token_hash = ?`
      ).bind(tokenHash).first<{ session_id: string; expires_at: string; user_id: string; phone: string }>();

      if (!row) return null;
      if (new Date(row.expires_at) < new Date()) {
        await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(row.session_id).run();
        return null;
      }
      return { id: row.user_id, phone: row.phone, token: rawToken };
    }

    try {
      // -------------------------------------------------------
      // ROOT / HEALTH
      // -------------------------------------------------------
      if (pathname === '' || pathname === '/' || pathname === '/api') {
        return jsonResponse({
          name: 'CreatSite API',
          version: '1.0.0',
          edge: 'cloudflare-workers-d1',
          status: 'online',
          timestamp: new Date().toISOString(),
        }, 200, request);
      }

      // -------------------------------------------------------
      // /api/auth/session
      // -------------------------------------------------------
      if (pathname === '/api/auth/session') {
        if (method === 'GET') {
          const auth = await getAuthUser();
          if (!auth) {
            return jsonResponse({ authenticated: false }, 200, request);
          }
          return jsonResponse({
            authenticated: true,
            user: { id: auth.id, phone: auth.phone },
          }, 200, request);
        }

        if (method === 'DELETE') {
          const auth = await getAuthUser();
          if (auth) {
            const tokenHash = hashSessionToken(auth.token, sessionSalt);
            await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
          }
          return jsonResponse({
            success: true,
            message: 'نشست کاربری با موفقیت خاتمه یافت.',
          }, 200, request);
        }
      }

      // -------------------------------------------------------
      // /api/auth/otp
      // -------------------------------------------------------
      if (pathname === '/api/auth/otp' && method === 'POST') {
        let body: any = {};
        try { body = await request.json(); } catch {}
        const rawPhone = body?.phone;
        const rawCode = body?.code;

        const normalizedPhone = normalizeIranianMobile(rawPhone);
        if (!normalizedPhone) {
          return jsonResponse({
            error: 'شماره موبایل وارد شده معتبر نیست. لطفاً یک شماره موبایل معتبر ایران (مانند ۰۹۱۲۳۴۵۶۷۸۹) وارد کنید.',
          }, 400, request);
        }

        // 1. Request OTP (code is empty)
        if (rawCode === undefined || rawCode === null || String(rawCode).trim() === '') {
          // Check rate limit: 60s cooldown
          const recent = await env.DB.prepare(
            `SELECT created_at FROM otp_codes WHERE phone = ? ORDER BY created_at DESC LIMIT 1`
          ).bind(normalizedPhone).first<{ created_at: string }>();

          if (recent) {
            const diffMs = Date.now() - new Date(recent.created_at).getTime();
            if (diffMs < 60000) {
              return jsonResponse({
                error: 'درخواست‌های مکرر. لطفاً ۶۰ ثانیه تا ارسال مجدد کد صبر کنید.',
                retryAfter: Math.ceil((60000 - diffMs) / 1000),
              }, 429, request);
            }
          }

          const code = Math.floor(100000 + Math.random() * 900000).toString();
          const codeHash = hashOtpCode(code, normalizedPhone, otpSalt);
          const otpId = 'otp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
          const expiresAt = new Date(Date.now() + 120000).toISOString();

          await env.DB.prepare(
            `INSERT INTO otp_codes (id, phone, code_hash, expires_at, attempts, created_at)
             VALUES (?, ?, ?, ?, 0, datetime('now'))`
          ).bind(otpId, normalizedPhone, codeHash, expiresAt).run();

          return jsonResponse({
            success: true,
            message: 'کد تایید ۶ رقمی ارسال شد.',
            expiresInSeconds: 120,
            debugCode: code, // Cloud dev convenience
          }, 200, request);
        }

        // 2. Verify OTP (code provided)
        const cleanCode = normalizePersianNumbers(String(rawCode)).replace(/\D/g, '').trim();
        if (!/^\d{6}$/.test(cleanCode)) {
          return jsonResponse({ error: 'کد تایید باید ۶ رقم باشد.' }, 400, request);
        }

        const activeOtp = await env.DB.prepare(
          `SELECT * FROM otp_codes 
           WHERE phone = ? AND consumed_at IS NULL AND expires_at > datetime('now') 
           ORDER BY created_at DESC LIMIT 1`
        ).bind(normalizedPhone).first<{ id: string; code_hash: string; attempts: number }>();

        if (!activeOtp) {
          return jsonResponse({
            error: 'کد تایید منقضی شده است یا وجود ندارد. لطفاً مجدداً درخواست دهید.',
          }, 400, request);
        }

        if (activeOtp.attempts >= 5) {
          return jsonResponse({
            error: 'تعداد تلاش‌های ناموفق بیش از حد مجاز است (۵ بار). لطفاً مجدداً کد درخواست کنید.',
          }, 429, request);
        }

        const expectedHash = hashOtpCode(cleanCode, normalizedPhone, otpSalt);
        if (expectedHash !== activeOtp.code_hash) {
          await env.DB.prepare(`UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?`).bind(activeOtp.id).run();
          const remaining = Math.max(0, 4 - activeOtp.attempts);
          return jsonResponse({
            error: 'کد تایید وارد شده نادرست است.',
            remainingAttempts: remaining,
          }, 400, request);
        }

        // Consume OTP
        await env.DB.prepare(`UPDATE otp_codes SET consumed_at = datetime('now') WHERE id = ?`).bind(activeOtp.id).run();

        // Find or create user
        let userRow = await env.DB.prepare(`SELECT * FROM users WHERE phone = ?`).bind(normalizedPhone).first<{ id: string; phone: string }>();
        if (!userRow) {
          const userId = 'user_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
          await env.DB.prepare(
            `INSERT INTO users (id, phone, created_at, updated_at) VALUES (?, ?, datetime('now'), datetime('now'))`
          ).bind(userId, normalizedPhone).run();
          userRow = { id: userId, phone: normalizedPhone };
        }

        // Create 30-day session
        const rawToken = generateSessionToken();
        const tokenHash = hashSessionToken(rawToken, sessionSalt);
        const sessionId = 'sess_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
        const sessionExpiresAt = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();

        await env.DB.prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, datetime('now'))`
        ).bind(sessionId, userRow.id, tokenHash, sessionExpiresAt).run();

        return jsonResponse({
          success: true,
          token: rawToken,
          user: { id: userRow.id, phone: userRow.phone },
        }, 200, request);
      }

      // -------------------------------------------------------
      // /api/sites
      // -------------------------------------------------------
      if (pathname === '/api/sites') {
        if (method === 'GET') {
          const auth = await getAuthUser();
          if (!auth) {
            return jsonResponse({ error: 'احراز هویت الزامی است. لطفاً وارد حساب خود شوید.' }, 401, request);
          }

          const rows = await env.DB.prepare(
            `SELECT * FROM projects WHERE owner_user_id = ? ORDER BY created_at DESC`
          ).bind(auth.id).all<any>();

          const sites = (rows.results || []).map((p: any) => {
            let parsed: any = {};
            try { parsed = JSON.parse(p.config_json); } catch {}
            const cfg = parsed.config || parsed;
            const b = cfg.business || {};
            return {
              id: p.id,
              handle: p.handle,
              name: b.name || p.handle,
              tagline: b.tagline || '',
              logo: b.logo || null,
              subdomain: p.subdomain,
              customDomain: p.custom_domain || null,
              status: p.status || 'draft',
              updatedAt: p.updated_at || p.created_at,
              publishedAt: p.status === 'live' ? p.updated_at : null,
              activePaletteHex: cfg.theme?.palette || '#0E7A5F',
            };
          });

          return jsonResponse({ sites }, 200, request);
        }
      }

      // -------------------------------------------------------
      // /api/sites/claim
      // -------------------------------------------------------
      if (pathname === '/api/sites/claim' && method === 'POST') {
        const auth = await getAuthUser();
        if (!auth) {
          return jsonResponse({ error: 'احراز هویت الزامی است. لطفاً ابتدا وارد حساب کاربری خود شوید.' }, 401, request);
        }

        let body: any = {};
        try { body = await request.json(); } catch {}
        const rawTarget = body?.handle || body?.projectId || body?.id || '';
        const cleanTarget = String(rawTarget)
          .replace(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\//, '')
          .replace(/[@/]/g, '')
          .trim()
          .toLowerCase();

        if (!cleanTarget) {
          return jsonResponse({ error: 'لطفاً آی‌دی یا شناسه سایت مورد نظر را وارد کنید.' }, 400, request);
        }

        const project = await env.DB.prepare(
          `SELECT * FROM projects WHERE handle = ? OR id = ? OR subdomain = ? LIMIT 1`
        ).bind(cleanTarget, cleanTarget, cleanTarget).first<any>();

        if (!project) {
          return jsonResponse({ error: `سایت "${cleanTarget}" یافت نشد.` }, 404, request);
        }

        await env.DB.prepare(
          `UPDATE projects SET owner_user_id = ?, updated_at = datetime('now') WHERE id = ?`
        ).bind(auth.id, project.id).run();

        let cfg: any = {};
        try { cfg = JSON.parse(project.config_json); } catch {}
        const finalCfg = cfg.config || cfg;

        return jsonResponse({
          success: true,
          message: `مالکیت سایت "${finalCfg.business?.name || project.handle}" با موفقیت به شما اختصاص یافت.`,
          site: finalCfg,
        }, 200, request);
      }

      // -------------------------------------------------------
      // /api/sites/:id (GET, PUT) & sub-routes
      // -------------------------------------------------------
      const siteMatch = pathname.match(/^\/api\/sites\/([^/]+)(?:\/([^/]+))?$/);
      if (siteMatch) {
        const siteIdOrHandle = decodeURIComponent(siteMatch[1]);
        const subAction = siteMatch[2];

        // /api/sites/:id/entitlement
        if (subAction === 'entitlement' && method === 'GET') {
          const auth = await getAuthUser();
          const ent = await env.DB.prepare(
            `SELECT * FROM entitlements WHERE project_id = ? AND status = 'active' ORDER BY created_at DESC LIMIT 1`
          ).bind(siteIdOrHandle).first<any>();

          return jsonResponse({
            success: true,
            hasActivePlan: Boolean(ent),
            planId: ent ? ent.plan_id : 'starter',
            entitlement: ent || null,
          }, 200, request);
        }

        // /api/sites/:id/publish
        if (subAction === 'publish' && method === 'POST') {
          await env.DB.prepare(
            `UPDATE projects SET status = 'live', updated_at = datetime('now') WHERE id = ? OR handle = ?`
          ).bind(siteIdOrHandle, siteIdOrHandle).run();
          return jsonResponse({ success: true, message: 'سایت با موفقیت منتشر شد.' }, 200, request);
        }

        // /api/sites/:id GET
        if (!subAction && method === 'GET') {
          const project = await env.DB.prepare(
            `SELECT * FROM projects WHERE id = ? OR handle = ? OR subdomain = ? LIMIT 1`
          ).bind(siteIdOrHandle, siteIdOrHandle, siteIdOrHandle).first<any>();

          if (!project) {
            return jsonResponse({ error: 'سایت مورد نظر یافت نشد.' }, 404, request);
          }
          let cfg: any = {};
          try { cfg = JSON.parse(project.config_json); } catch {}
          return jsonResponse(cfg.config || cfg, 200, request);
        }

        // /api/sites/:id PUT
        if (!subAction && method === 'PUT') {
          const auth = await getAuthUser();
          if (!auth) {
            return jsonResponse({ error: 'احراز هویت الزامی است.' }, 401, request);
          }
          let body: any = {};
          try { body = await request.json(); } catch {}
          await env.DB.prepare(
            `UPDATE projects SET config_json = ?, updated_at = datetime('now') WHERE (id = ? OR handle = ?) AND (owner_user_id = ? OR owner_user_id IS NULL)`
          ).bind(JSON.stringify(body), siteIdOrHandle, siteIdOrHandle, auth.id).run();

          return jsonResponse({ success: true, message: 'تنظیمات سایت به‌روزرسانی شد.' }, 200, request);
        }
      }

      // -------------------------------------------------------
      // /api/leads
      // -------------------------------------------------------
      if (pathname === '/api/leads') {
        if (method === 'POST') {
          let body: any = {};
          try { body = await request.json(); } catch {}
          const { projectId, handle, ownerName, ownerPhone, requestedAction, desiredDomain, temperature = 'warm', notes } = body;

          if (!ownerPhone) {
            return jsonResponse({ error: 'شماره موبایل الزامی است.' }, 400, request);
          }

          const leadId = 'lead_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
          const createdAt = new Date().toISOString();

          await env.DB.prepare(
            `INSERT INTO leads (id, project_id, handle, owner_name, owner_phone, requested_action, desired_domain, temperature, notes, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).bind(
            leadId,
            projectId || 'general',
            handle || 'unknown',
            ownerName || null,
            ownerPhone,
            requestedAction || 'custom_domain',
            desiredDomain || null,
            temperature,
            notes || null,
            createdAt
          ).run();

          return jsonResponse({
            success: true,
            lead: {
              id: leadId,
              projectId: projectId || 'general',
              handle: handle || 'unknown',
              ownerName: ownerName || null,
              ownerPhone,
              requestedAction: requestedAction || 'custom_domain',
              desiredDomain: desiredDomain || null,
              temperature,
              notes: notes || null,
              createdAt,
            },
          }, 200, request);
        }

        if (method === 'GET') {
          const rows = await env.DB.prepare(`SELECT * FROM leads ORDER BY created_at DESC`).all<any>();
          return jsonResponse({ success: true, leads: rows.results || [] }, 200, request);
        }
      }

      // -------------------------------------------------------
      // /api/bookings
      // -------------------------------------------------------
      if (pathname === '/api/bookings') {
        if (method === 'POST') {
          let body: any = {};
          try { body = await request.json(); } catch {}
          const { projectId, customerName, customerPhone, selectedService, preferredTime } = body;

          if (!customerName || !customerPhone) {
            return jsonResponse({ error: 'نام و شماره تماس الزامی است.' }, 400, request);
          }

          const bookingId = 'booking_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
          const createdAt = new Date().toISOString();

          await env.DB.prepare(
            `INSERT INTO booking_submissions (id, project_id, customer_name, customer_phone, selected_service, preferred_time, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          ).bind(
            bookingId,
            projectId || 'general',
            customerName,
            customerPhone,
            selectedService || 'عمومی',
            preferredTime || 'عصر',
            createdAt
          ).run();

          return jsonResponse({
            success: true,
            booking: {
              id: bookingId,
              projectId: projectId || 'general',
              customerName,
              customerPhone,
              selectedService: selectedService || 'عمومی',
              preferredTime: preferredTime || 'عصر',
              createdAt,
            },
          }, 200, request);
        }

        if (method === 'GET') {
          const rows = await env.DB.prepare(`SELECT * FROM booking_submissions ORDER BY created_at DESC`).all<any>();
          return jsonResponse({ success: true, bookings: rows.results || [] }, 200, request);
        }
      }

      // -------------------------------------------------------
      // /api/plans & /api/billing/plans
      // -------------------------------------------------------
      if (pathname === '/api/plans' || pathname === '/api/billing/plans') {
        return jsonResponse({ plans: BASE_PLANS }, 200, request);
      }

      // -------------------------------------------------------
      // /api/billing/orders
      // -------------------------------------------------------
      if (pathname === '/api/billing/orders') {
        if (method === 'GET') {
          const auth = await getAuthUser();
          if (!auth) {
            return jsonResponse({ error: 'احراز هویت الزامی است.' }, 401, request);
          }
          const rows = await env.DB.prepare(`SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC`).bind(auth.id).all<any>();
          return jsonResponse({ orders: rows.results || [] }, 200, request);
        }

        if (method === 'POST') {
          const auth = await getAuthUser();
          if (!auth) {
            return jsonResponse({ error: 'احراز هویت الزامی است.' }, 401, request);
          }
          let body: any = {};
          try { body = await request.json(); } catch {}
          const { projectId, planId } = body || {};

          if (!projectId || !planId) {
            return jsonResponse({ error: 'شناسه سایت و پلن الزامی است.' }, 400, request);
          }

          const targetPlan = BASE_PLANS.find(p => p.id === planId);
          if (!targetPlan) {
            return jsonResponse({ error: 'پلن انتخابی معتبر نیست.' }, 404, request);
          }

          const orderId = 'ord_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
          const createdAt = new Date().toISOString();

          await env.DB.prepare(
            `INSERT INTO orders (id, user_id, project_id, plan_id, amount_toman, status, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, 'pending_payment', ?, ?)`
          ).bind(orderId, auth.id, projectId, planId, targetPlan.priceToman, createdAt, createdAt).run();

          return jsonResponse({
            success: true,
            order: {
              id: orderId,
              userId: auth.id,
              projectId,
              planId,
              amountToman: targetPlan.priceToman,
              status: 'pending_payment',
              createdAt,
            },
          }, 200, request);
        }
      }

      // -------------------------------------------------------
      // /api/admin/health
      // -------------------------------------------------------
      if (pathname === '/api/admin/health' && method === 'GET') {
        const tableCounts: Record<string, number> = {};
        const tables = ['users', 'projects', 'orders', 'entitlements', 'leads', 'booking_submissions', 'sessions', 'otp_codes', 'crawl_cache'];

        for (const t of tables) {
          try {
            const countRow = await env.DB.prepare(`SELECT count(*) as c FROM ${t}`).first<{ c: number }>();
            tableCounts[t] = countRow?.c || 0;
          } catch {
            tableCounts[t] = -1;
          }
        }

        return jsonResponse({
          success: true,
          status: 'healthy',
          timestamp: new Date().toISOString(),
          database: {
            reachable: true,
            engine: 'Cloudflare D1 SQLite',
            tableCounts,
          },
          storage: {
            engine: 'Cloudflare D1 & Workers Storage',
            writable: true,
          },
        }, 200, request);
      }

      // -------------------------------------------------------
      // /api/crawl (POST)
      // -------------------------------------------------------
      if (pathname === '/api/crawl' && method === 'POST') {
        let body: any = {};
        try { body = await request.json(); } catch {}
        const rawHandle = body?.handle || '';
        const tier = body?.tier || 'fast';
        const vertical = body?.vertical || 'corporate';

        const cleanHandle = String(rawHandle)
          .replace(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\//, '')
          .replace(/[@/]/g, '')
          .trim()
          .toLowerCase();

        if (!cleanHandle) {
          return jsonResponse({ success: false, error: 'لطفاً آی‌دی پیج اینستاگرام را وارد کنید.' }, 400, request);
        }

        // Check if handle is cached in D1 crawl_cache or projects
        const cachedProject = await env.DB.prepare(
          `SELECT * FROM projects WHERE handle = ? LIMIT 1`
        ).bind(cleanHandle).first<any>();

        if (cachedProject) {
          let parsed: any = {};
          try { parsed = JSON.parse(cachedProject.config_json); } catch {}
          return jsonResponse({
            success: true,
            projectId: cachedProject.id,
            config: parsed.config || parsed,
            source: 'd1_cached_project',
          }, 200, request);
        }

        const cacheRow = await env.DB.prepare(
          `SELECT * FROM crawl_cache WHERE handle = ? LIMIT 1`
        ).bind(cleanHandle).first<any>();

        if (cacheRow) {
          return jsonResponse({
            success: true,
            projectId: `crawl-${cleanHandle}-${Date.now().toString(36)}`,
            source: 'd1_crawl_cache',
          }, 200, request);
        }

        // Live crawler cannot run in Worker isolate
        return jsonResponse({
          success: false,
          code: 'CRAWLER_REQUIRES_PERSISTENT_HOST',
          error: `خزش زنده پیج اینستاگرام (${cleanHandle}) به دلیل نیاز به کروم و رندرر دودویی، نیازمند سرور پایدار است و روی ورکر اجرا نمی‌شود. برای تست عملکرد فرانت‌اند از هندل ثبت‌شده @appwebino استفاده کنید.`,
          handle: cleanHandle,
        }, 400, request);
      }

      // -------------------------------------------------------
      // 404 Fallback
      // -------------------------------------------------------
      return jsonResponse({
        error: 'Not Found',
        path: pathname,
      }, 404, request);

    } catch (err: any) {
      return jsonResponse({
        error: err.message || 'Internal Server Error',
        stack: err.stack,
      }, 500, request);
    }
  },
};
