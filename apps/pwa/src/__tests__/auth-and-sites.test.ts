import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import path from 'node:path';
import fs from 'node:fs';
import { getDevOutbox, getRepository, closeDb, SqliteRepository } from '@instasite/shared';
import { PersistentProjectStore, store } from '../lib/store';

// Route Handlers under test
import { POST as handleOtpPost } from '../app/api/auth/otp/route';
import { GET as handleSessionGet, DELETE as handleSessionDelete } from '../app/api/auth/session/route';
import { GET as handleSitesGet } from '../app/api/sites/route';
import {
  GET as handleSiteGetById,
  PUT as handleSitePutById,
  DELETE as handleSiteDeleteById,
} from '../app/api/sites/[id]/route';
import { POST as handleSiteClaim } from '../app/api/sites/claim/route';

const testDbPath = path.join(process.cwd(), 'storage', 'test-pwa-routes.db');
const testOutboxPath = path.join(process.cwd(), 'storage', 'test-pwa-outbox.json');

describe('Task 5.1: Real Accounts & My Sites API Integration', () => {
  before(() => {
    process.env.SQLITE_DB_PATH = testDbPath;
    process.env.SMS_DEV_MODE = 'true';
    process.env.SMS_OUTBOX_PATH = testOutboxPath;

    closeDb();
    if (fs.existsSync(testDbPath)) {
      try { fs.unlinkSync(testDbPath); } catch {}
    }
    if (fs.existsSync(testOutboxPath)) {
      try { fs.unlinkSync(testOutboxPath); } catch {}
    }

    const testRepo = new SqliteRepository(testDbPath);
    (globalThis as any).__instasite_sqlite_store__ = new PersistentProjectStore(testRepo);
  });

  after(() => {
    closeDb();
    if (fs.existsSync(testDbPath)) {
      try { fs.unlinkSync(testDbPath); } catch {}
    }
    if (fs.existsSync(testOutboxPath)) {
      try { fs.unlinkSync(testOutboxPath); } catch {}
    }
  });

  it('Happy Path: Request OTP → Read Outbox → Verify → Session → Link @appwebino → List Shows It', async () => {
    const rawPersianPhone = '۰۹۱۲۹۸۷۶۵۴۳';
    const normalizedPhone = '09129876543';

    // 1. Request OTP using Persian numeral format
    const reqOtpRequest = new Request('http://localhost:3000/api/auth/otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: rawPersianPhone }),
    });

    const reqOtpRes = await handleOtpPost(reqOtpRequest);
    assert.strictEqual(reqOtpRes.status, 200);
    const reqOtpBody = await reqOtpRes.json();
    assert.strictEqual(reqOtpBody.success, true);
    assert.strictEqual(reqOtpBody.expiresInSeconds, 120);

    // 2. Read code from Dev Outbox
    const devOutbox = getDevOutbox(testOutboxPath);
    const code = devOutbox.getLatestCode(normalizedPhone);
    assert.ok(code, 'Expected OTP code to be written to dev outbox file');
    assert.match(code, /^\d{6}$/, 'Expected 6-digit code');

    // 3. Verify OTP
    const verifyRequest = new Request('http://localhost:3000/api/auth/otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: rawPersianPhone, code }),
    });

    const verifyRes = await handleOtpPost(verifyRequest);
    assert.strictEqual(verifyRes.status, 200);
    const verifyBody = await verifyRes.json();
    assert.strictEqual(verifyBody.success, true);
    assert.ok(verifyBody.token, 'Expected session token in response');
    assert.strictEqual(verifyBody.user.phone, normalizedPhone);

    const sessionToken = verifyBody.token;

    // 4. Validate session endpoint
    const sessionRequest = new Request('http://localhost:3000/api/auth/session', {
      method: 'GET',
      headers: { Authorization: `Bearer ${sessionToken}` },
    });
    const sessionRes = await handleSessionGet(sessionRequest);
    assert.strictEqual(sessionRes.status, 200);
    const sessionBody = await sessionRes.json();
    assert.strictEqual(sessionBody.authenticated, true);
    assert.strictEqual(sessionBody.user.phone, normalizedPhone);

    // 5. Initial My Sites list should be empty
    const initialListReq = new Request('http://localhost:3000/api/sites', {
      method: 'GET',
      headers: { Authorization: `Bearer ${sessionToken}` },
    });
    const initialListRes = await handleSitesGet(initialListReq);
    assert.strictEqual(initialListRes.status, 200);
    const initialListBody = await initialListRes.json();
    assert.deepStrictEqual(initialListBody.sites, []);

    // 6. Claim / Link real crawled @appwebino site to this user
    const claimReq = new Request('http://localhost:3000/api/sites/claim', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ handle: 'appwebino' }),
    });
    const claimRes = await handleSiteClaim(claimReq);
    assert.strictEqual(claimRes.status, 200);
    const claimBody = await claimRes.json();
    assert.strictEqual(claimBody.success, true);
    assert.strictEqual(claimBody.site.business.handle, 'appwebino');
    assert.strictEqual(claimBody.site.ownerUserId, verifyBody.user.id);

    // 7. My Sites list now contains @appwebino
    const sitesListReq = new Request('http://localhost:3000/api/sites', {
      method: 'GET',
      headers: { Authorization: `Bearer ${sessionToken}` },
    });
    const sitesListRes = await handleSitesGet(sitesListReq);
    assert.strictEqual(sitesListRes.status, 200);
    const sitesListBody = await sitesListRes.json();
    assert.strictEqual(sitesListBody.sites.length, 1);
    assert.strictEqual(sitesListBody.sites[0].business.handle, 'appwebino');
    assert.strictEqual(sitesListBody.sites[0].ownerUserId, verifyBody.user.id);

    // 8. Fetch single site config via /api/sites/:id (authenticated as owner)
    const fetchSiteReq = new Request('http://localhost:3000/api/sites/appwebino', {
      method: 'GET',
      headers: { Authorization: `Bearer ${sessionToken}` },
    });
    const fetchSiteRes = await handleSiteGetById(fetchSiteReq, {
      params: Promise.resolve({ id: 'appwebino' }),
    });
    assert.strictEqual(fetchSiteRes.status, 200);
    const fetchSiteBody = await fetchSiteRes.json();
    assert.strictEqual(fetchSiteBody.business.handle, 'appwebino');

    // 9. Logout
    const logoutReq = new Request('http://localhost:3000/api/auth/session', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${sessionToken}` },
    });
    const logoutRes = await handleSessionDelete(logoutReq);
    assert.strictEqual(logoutRes.status, 200);

    // 10. Session is now invalid
    const postLogoutReq = new Request('http://localhost:3000/api/auth/session', {
      method: 'GET',
      headers: { Authorization: `Bearer ${sessionToken}` },
    });
    const postLogoutRes = await handleSessionGet(postLogoutReq);
    const postLogoutBody = await postLogoutRes.json();
    assert.strictEqual(postLogoutBody.authenticated, false);
  });

  it('Negative Test: Reject invalid phone numbers', async () => {
    const invalidNumbers = ['02188888888', '123456', '0912345678', 'invalid_str'];

    for (const phone of invalidNumbers) {
      const req = new Request('http://localhost:3000/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
      });
      const res = await handleOtpPost(req);
      assert.strictEqual(res.status, 400);
      const data = await res.json();
      assert.ok(data.error);
    }
  });

  it('Negative Test: Rate limit when requesting OTP twice within 60s', async () => {
    const phone = '09351112233';

    // First request succeeds
    const req1 = new Request('http://localhost:3000/api/auth/otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone }),
    });
    const res1 = await handleOtpPost(req1);
    assert.strictEqual(res1.status, 200);

    // Immediate second request fails with 429
    const req2 = new Request('http://localhost:3000/api/auth/otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone }),
    });
    const res2 = await handleOtpPost(req2);
    assert.strictEqual(res2.status, 429);
    const data2 = await res2.json();
    assert.ok(data2.error.includes('درخواست‌های مکرر'));
    assert.strictEqual(data2.retryAfter, 60);
  });

  it('Negative Test: Wrong OTP code decrements attempts and rejects after 5 failures', async () => {
    const phone = '09362223344';

    // Request OTP
    await handleOtpPost(
      new Request('http://localhost:3000/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
      })
    );

    // Wrong code attempts 1..4
    for (let attempt = 1; attempt <= 4; attempt++) {
      const wrongReq = new Request('http://localhost:3000/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, code: '000000' }),
      });
      const wrongRes = await handleOtpPost(wrongReq);
      assert.strictEqual(wrongRes.status, 400);
      const wrongBody = await wrongRes.json();
      assert.strictEqual(wrongBody.remainingAttempts, 5 - attempt);
    }

    // 5th wrong attempt
    const attempt5 = await handleOtpPost(
      new Request('http://localhost:3000/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, code: '000000' }),
      })
    );
    assert.strictEqual(attempt5.status, 400);
    const body5 = await attempt5.json();
    assert.strictEqual(body5.remainingAttempts, 0);

    // 6th attempt is blocked with 429 max attempts
    const attempt6 = await handleOtpPost(
      new Request('http://localhost:3000/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, code: '000000' }),
      })
    );
    assert.strictEqual(attempt6.status, 429);
    const body6 = await attempt6.json();
    assert.ok(body6.error.includes('تعداد تلاش‌های ناموفق'));
  });

  it('Negative Test: Unauthenticated access to My Sites returns 401', async () => {
    // 1. GET /api/sites without auth header
    const listReq = new Request('http://localhost:3000/api/sites', {
      method: 'GET',
    });
    const listRes = await handleSitesGet(listReq);
    assert.strictEqual(listRes.status, 401);

    // 2. POST /api/sites/claim without auth header
    const claimReq = new Request('http://localhost:3000/api/sites/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handle: 'appwebino' }),
    });
    const claimRes = await handleSiteClaim(claimReq);
    assert.strictEqual(claimRes.status, 401);

    // 3. DELETE /api/sites/proj_123 without auth header
    const deleteReq = new Request('http://localhost:3000/api/sites/proj_123', {
      method: 'DELETE',
    });
    const deleteRes = await handleSiteDeleteById(deleteReq, {
      params: Promise.resolve({ id: 'proj_123' }),
    });
    assert.strictEqual(deleteRes.status, 401);
  });

  it('Negative Test: Reject expired OTP code (400, no session issued)', async () => {
    const expiredPhone = '09389998877';
    // Create an OTP with negative TTL so its expires_at is already in the past
    // Production 2-minute TTL logic in POST is strictly preserved
    store.createOtp(expiredPhone, '445566', -1000);

    const verifyReq = new Request('http://localhost:3000/api/auth/otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: expiredPhone, code: '445566' }),
    });

    const verifyRes = await handleOtpPost(verifyReq);
    assert.strictEqual(verifyRes.status, 400);
    const data = await verifyRes.json();
    assert.ok(data.error.includes('منقضی شده است'));
    assert.strictEqual(data.token, undefined);

    // Verify user was NOT issued any session
    const user = store.getUserByPhone(expiredPhone);
    assert.strictEqual(user, null);
  });

  it('Negative Test: Site endpoint auth — 401 unauthenticated and 403 non-owner', async () => {
    // 1. Unauthenticated requests to /api/sites/:id
    const unauthGet = await handleSiteGetById(
      new Request('http://localhost:3000/api/sites/appwebino', { method: 'GET' }),
      { params: Promise.resolve({ id: 'appwebino' }) }
    );
    assert.strictEqual(unauthGet.status, 401);

    const unauthPut = await handleSitePutById(
      new Request('http://localhost:3000/api/sites/appwebino', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ id: 'appwebino' }) }
    );
    assert.strictEqual(unauthPut.status, 401);

    const unauthDelete = await handleSiteDeleteById(
      new Request('http://localhost:3000/api/sites/appwebino', { method: 'DELETE' }),
      { params: Promise.resolve({ id: 'appwebino' }) }
    );
    assert.strictEqual(unauthDelete.status, 401);

    // 2. Create another user (User B) and try to access @appwebino owned by User A
    const userB = store.findOrCreateUserByPhone('09120000002');
    const { rawToken: tokenUserB } = store.createSession(userB.id);

    // User B tries to GET @appwebino -> 403 Forbidden
    const forbiddenGet = await handleSiteGetById(
      new Request('http://localhost:3000/api/sites/appwebino', {
        method: 'GET',
        headers: { Authorization: `Bearer ${tokenUserB}` },
      }),
      { params: Promise.resolve({ id: 'appwebino' }) }
    );
    assert.strictEqual(forbiddenGet.status, 403);
    const getBody = await forbiddenGet.json();
    assert.ok(getBody.error.includes('دسترسی'));

    // User B tries to PUT @appwebino -> 403 Forbidden
    const forbiddenPut = await handleSitePutById(
      new Request('http://localhost:3000/api/sites/appwebino', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenUserB}`,
        },
        body: JSON.stringify({ business: { name: 'Unauthorized Name' } }),
      }),
      { params: Promise.resolve({ id: 'appwebino' }) }
    );
    assert.strictEqual(forbiddenPut.status, 403);
    const putBody = await forbiddenPut.json();
    assert.ok(putBody.error.includes('دسترسی'));

    // User B tries to DELETE @appwebino -> 403 Forbidden
    const forbiddenDelete = await handleSiteDeleteById(
      new Request('http://localhost:3000/api/sites/appwebino', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tokenUserB}` },
      }),
      { params: Promise.resolve({ id: 'appwebino' }) }
    );
    assert.strictEqual(forbiddenDelete.status, 403);
    const deleteBody = await forbiddenDelete.json();
    assert.ok(deleteBody.error.includes('دسترسی'));
  });
});
