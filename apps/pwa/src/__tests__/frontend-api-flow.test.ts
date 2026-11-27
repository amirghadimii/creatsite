import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { ApiClient, ApiError, projectToSiteData } from '../../../pwacreat-web/src/lib/api';
import { getDevOutbox, closeDb, SqliteRepository } from '@instasite/shared';
import { PersistentProjectStore } from '../lib/store';

// Import real route handlers from apps/pwa
import { POST as handleOtpPost, OPTIONS as handleOtpOptions } from '../app/api/auth/otp/route';
import {
  GET as handleSessionGet,
  DELETE as handleSessionDelete,
  OPTIONS as handleSessionOptions,
} from '../app/api/auth/session/route';
import { GET as handleSitesGet, OPTIONS as handleSitesOptions } from '../app/api/sites/route';
import {
  GET as handleSiteGetById,
  PUT as handleSitePutById,
  DELETE as handleSiteDeleteById,
  OPTIONS as handleSiteOptions,
} from '../app/api/sites/[id]/route';
import { POST as handleSiteClaim, OPTIONS as handleClaimOptions } from '../app/api/sites/claim/route';

const testDbPath = path.resolve(process.cwd(), 'storage/test-frontend-flow.db');
const testOutboxPath = path.resolve(process.cwd(), 'storage/test-frontend-outbox.json');

describe('Task 5.2 Flow Proof: Frontend Wiring to Real API', () => {
  let server: http.Server;
  let serverUrl: string;
  let client: ApiClient;

  before(async () => {
    // 1. Setup isolated database and outbox for test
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

    // 2. Start real Node HTTP server serving the apps/pwa routes
    server = http.createServer(async (req, res) => {
      const urlStr = `http://${req.headers.host || '127.0.0.1'}${req.url}`;
      const urlObj = new URL(urlStr);
      const pathname = urlObj.pathname;
      const method = req.method?.toUpperCase() || 'GET';

      const chunks: Buffer[] = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', async () => {
        try {
          const body = ['POST', 'PUT', 'PATCH'].includes(method) ? Buffer.concat(chunks) : undefined;
          const headers = new Headers();
          for (const [k, v] of Object.entries(req.headers)) {
            if (v) {
              if (Array.isArray(v)) {
                v.forEach((val) => headers.append(k, val));
              } else {
                headers.set(k, v);
              }
            }
          }

          const webRequest = new Request(urlStr, {
            method,
            headers,
            body,
          });

          let webResponse: Response | null = null;

          if (pathname === '/api/auth/otp') {
            if (method === 'OPTIONS') webResponse = await handleOtpOptions(webRequest);
            else if (method === 'POST') webResponse = await handleOtpPost(webRequest);
          } else if (pathname === '/api/auth/session') {
            if (method === 'OPTIONS') webResponse = await handleSessionOptions(webRequest);
            else if (method === 'GET') webResponse = await handleSessionGet(webRequest);
            else if (method === 'DELETE') webResponse = await handleSessionDelete(webRequest);
          } else if (pathname === '/api/sites/claim') {
            if (method === 'OPTIONS') webResponse = await handleClaimOptions(webRequest);
            else if (method === 'POST') webResponse = await handleSiteClaim(webRequest);
          } else if (pathname === '/api/sites') {
            if (method === 'OPTIONS') webResponse = await handleSitesOptions(webRequest);
            else if (method === 'GET') webResponse = await handleSitesGet(webRequest);
          } else if (pathname.startsWith('/api/sites/')) {
            const sub = pathname.replace('/api/sites/', '');
            const id = decodeURIComponent(sub);
            const paramsPromise = Promise.resolve({ id });
            if (method === 'OPTIONS') webResponse = await handleSiteOptions(webRequest);
            else if (method === 'GET') webResponse = await handleSiteGetById(webRequest, { params: paramsPromise });
            else if (method === 'PUT') webResponse = await handleSitePutById(webRequest, { params: paramsPromise });
            else if (method === 'DELETE') webResponse = await handleSiteDeleteById(webRequest, { params: paramsPromise });
          }

          if (!webResponse) {
            res.statusCode = 404;
            res.end(JSON.stringify({ error: 'Not found' }));
            return;
          }

          res.statusCode = webResponse.status;
          webResponse.headers.forEach((val, key) => {
            res.setHeader(key, val);
          });

          const resBuf = Buffer.from(await webResponse.arrayBuffer());
          res.end(resBuf);
        } catch (err: any) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: err?.message || 'Server error' }));
        }
      });
    });

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address() as any;
        serverUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    client = new ApiClient(serverUrl);
  });

  after(async () => {
    closeDb();
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    if (fs.existsSync(testDbPath)) {
      try { fs.unlinkSync(testDbPath); } catch {}
    }
    if (fs.existsSync(testOutboxPath)) {
      try { fs.unlinkSync(testOutboxPath); } catch {}
    }
  });

  it('Full Flow Proof: Request OTP → Read Outbox → Verify → Claim @appwebino → My Sites returns real @appwebino', async () => {
    const testPhone = '۰۹۱۲۳۴۵۹۹۸۸';
    const normalizedPhone = '09123459988';

    // 1. Client requests OTP for test phone number
    const reqRes = await client.requestOtp(testPhone);
    assert.strictEqual(reqRes.success, true);
    assert.strictEqual(reqRes.expiresInSeconds, 120);

    // 2. Read generated OTP code from dev outbox storage
    const devOutbox = getDevOutbox(testOutboxPath);
    const code = devOutbox.getLatestCode(normalizedPhone);
    assert.ok(code, 'Expected OTP code to be written to test outbox');
    assert.match(code, /^\d{6}$/, 'Expected 6-digit code');

    // 3. Client verifies OTP code
    const verifyRes = await client.verifyOtp(testPhone, code);
    assert.strictEqual(verifyRes.success, true);
    assert.ok(verifyRes.token, 'Expected session token');
    assert.strictEqual(verifyRes.user.phone, normalizedPhone);
    assert.strictEqual(client.getToken(), verifyRes.token);

    // 4. Verify session check returns authenticated user
    const session = await client.checkSession();
    assert.strictEqual(session.authenticated, true);
    assert.strictEqual(session.user?.phone, normalizedPhone);

    // 5. Initial My Sites call returns honest empty list (0 sites)
    const initialSites = await client.getSites();
    assert.strictEqual(initialSites.length, 0);

    // 6. Claim real @appwebino crawl on disk
    const claimRes = await client.claimSite('appwebino');
    assert.strictEqual(claimRes.success, true);
    assert.strictEqual(claimRes.site.business.handle, 'appwebino');
    assert.ok(claimRes.site.business.name.includes('اپ وبینو') || claimRes.site.business.name.includes('appwebino'));

    // 7. My Sites call returns the real @appwebino site
    const sites = await client.getSites();
    assert.strictEqual(sites.length, 1);
    const appwebinoSite = sites[0];
    assert.strictEqual(appwebinoSite.business.handle, 'appwebino');
    assert.ok(appwebinoSite.business.name.includes('اپ وبینو') || appwebinoSite.business.name.includes('appwebino'));
    assert.strictEqual(appwebinoSite.publish.status, 'live');
    assert.ok(appwebinoSite.publish.subdomain === 'appwebino');

    // 8. Site opening loads that site's real config from GET /api/sites/:id
    const loadedConfig = await client.getSite('appwebino');
    assert.strictEqual(loadedConfig.business.handle, 'appwebino');
    assert.ok(loadedConfig.business.services && loadedConfig.business.services.length > 0);

    // 9. Client adapter converts real server config to SiteData for preview/studio
    const adapted = projectToSiteData(loadedConfig);
    assert.strictEqual(adapted.handle, 'appwebino');
    assert.strictEqual(adapted.isSample, false);
    assert.strictEqual(adapted.paletteKey, 'navy');
    assert.ok(adapted.items.length >= 10, 'Expected real service items to be adapted');

    // 10. Client logout clears session and subsequent My Sites call returns 401
    await client.logout();
    assert.strictEqual(client.getToken(), null);

    try {
      await client.getSites();
      assert.fail('Expected 401 ApiError after logout');
    } catch (err: any) {
      assert.ok(err instanceof ApiError);
      assert.strictEqual(err.status, 401);
      assert.strictEqual(err.isUnauthorized(), true);
    }
  });
});
