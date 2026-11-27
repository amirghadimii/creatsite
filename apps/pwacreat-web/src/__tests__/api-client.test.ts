import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { ApiClient, ApiError, projectToSiteData } from '../lib/api';
import type { SiteListItem } from '../lib/api-types';

describe('ApiClient Unit Tests', () => {
  let client: ApiClient;

  beforeEach(() => {
    client = new ApiClient('http://localhost:3000');
    client.clearToken();
  });

  it('manages session token in memory', () => {
    assert.strictEqual(client.getToken(), null);
    client.setToken('test-token-12345');
    assert.strictEqual(client.getToken(), 'test-token-12345');
    client.clearToken();
    assert.strictEqual(client.getToken(), null);
  });

  it('correctly maps 400 Bad Request to ApiError', async () => {
    // Mock global fetch
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      return new Response(
        JSON.stringify({ error: 'کد تایید نادرست است', remainingAttempts: 3 }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    };

    try {
      await client.verifyOtp('09121234567', '999999');
      assert.fail('Expected ApiError to be thrown');
    } catch (err: any) {
      assert.ok(err instanceof ApiError);
      assert.strictEqual(err.status, 400);
      assert.strictEqual(err.isBadRequest(), true);
      assert.strictEqual(err.isUnauthorized(), false);
      assert.strictEqual(err.remainingAttempts, 3);
      assert.strictEqual(err.message, 'کد تایید نادرست است');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('correctly maps 401 Unauthorized to ApiError', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      return new Response(
        JSON.stringify({ error: 'احراز هویت الزامی است' }),
        {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    };

    try {
      await client.getSites();
      assert.fail('Expected ApiError to be thrown');
    } catch (err: any) {
      assert.ok(err instanceof ApiError);
      assert.strictEqual(err.status, 401);
      assert.strictEqual(err.isUnauthorized(), true);
      assert.strictEqual(err.isForbidden(), false);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('correctly maps 403 Forbidden to ApiError', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      return new Response(
        JSON.stringify({ error: 'شما دسترسی مشاهده این سایت را ندارید.' }),
        {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    };

    try {
      await client.getSite('site-other-user');
      assert.fail('Expected ApiError to be thrown');
    } catch (err: any) {
      assert.ok(err instanceof ApiError);
      assert.strictEqual(err.status, 403);
      assert.strictEqual(err.isForbidden(), true);
      assert.strictEqual(err.isUnauthorized(), false);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('correctly maps 429 Rate Limited to ApiError with retryAfter', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      return new Response(
        JSON.stringify({ error: 'درخواست‌های مکرر. لطفاً ۶۰ ثانیه صبر کنید.', retryAfter: 60 }),
        {
          status: 429,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    };

    try {
      await client.requestOtp('09121234567');
      assert.fail('Expected ApiError to be thrown');
    } catch (err: any) {
      assert.ok(err instanceof ApiError);
      assert.strictEqual(err.status, 429);
      assert.strictEqual(err.isRateLimited(), true);
      assert.strictEqual(err.retryAfter, 60);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('attaches Authorization header when token exists and includes credentials', async () => {
    let capturedHeaders: any = null;
    let capturedCredentials: any = null;

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (_url: any, init: any) => {
      capturedHeaders = init?.headers;
      capturedCredentials = init?.credentials;
      return new Response(
        JSON.stringify({ sites: [] }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    };

    try {
      client.setToken('secure-session-token-999');
      const sites = await client.getSites();
      assert.deepStrictEqual(sites, []);
      assert.strictEqual(capturedCredentials, 'include');
      assert.strictEqual(capturedHeaders['Authorization'], 'Bearer secure-session-token-999');
      assert.strictEqual(capturedHeaders['Content-Type'], 'application/json');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('verifyOtp saves token and clears on logout', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url: any, init: any) => {
      const u = String(url);
      if (u.includes('/api/auth/otp')) {
        return new Response(
          JSON.stringify({
            success: true,
            token: 'new-issued-session-token',
            user: { id: 'u1', phone: '09123456789' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (u.includes('/api/auth/session') && init?.method === 'DELETE') {
        return new Response(
          JSON.stringify({ success: true, message: 'با موفقیت خارج شدید.' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('{}', { status: 200 });
    };

    try {
      const verifyRes = await client.verifyOtp('09123456789', '123456');
      assert.strictEqual(verifyRes.token, 'new-issued-session-token');
      assert.strictEqual(client.getToken(), 'new-issued-session-token');

      await client.logout();
      assert.strictEqual(client.getToken(), null);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('projectToSiteData correctly adapts backend SiteListItem to frontend SiteData', () => {
    const backendSite: SiteListItem = {
      projectId: 'project-appwebino',
      business: {
        handle: 'appwebino',
        name: 'آژانس دیجیتال مارکتینگ اپوبینو',
        tagline: 'طراحی وب و توسعه نرم‌افزار',
        phones: ['09123456789'],
        addresses: [{ branch: 'مرکزی', text: 'تهران، خیابان ولیعصر' }],
        services: [
          { id: 's1', title: 'طراحی PWA', description: 'توسعه وب‌اپلیکیشن مستقل', price: 15000000 },
          { id: 's2', title: 'سئو تخصصی', description: 'بهینه‌سازی موتورهای جستجو', price: 10000000 },
        ],
      },
      publish: {
        subdomain: 'appwebino',
        customDomain: 'appwebino.ir',
        status: 'live',
      },
      design: {
        template: 'modern',
        paletteId: 'navy-silver',
        tokens: {
          '--color-primary': '#0F2744',
        },
      },
      createdAt: '2026-11-25T12:00:00Z',
    };

    const siteData = projectToSiteData(backendSite);
    assert.strictEqual(siteData.id, 'project-appwebino');
    assert.strictEqual(siteData.handle, 'appwebino');
    assert.strictEqual(siteData.title, 'آژانس دیجیتال مارکتینگ اپوبینو');
    assert.strictEqual(siteData.domain, 'appwebino.ir');
    assert.strictEqual(siteData.paletteKey, 'navy');
    assert.strictEqual(siteData.themeColor, '#0F2744');
    assert.strictEqual(siteData.isSample, false);
    assert.strictEqual(siteData.items.length, 2);
    assert.strictEqual(siteData.items[0].title, 'طراحی PWA');
    assert.strictEqual(siteData.items[0].price, 15000000);
  });
});
