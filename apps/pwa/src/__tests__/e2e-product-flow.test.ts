import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { getDevOutbox, closeDb, SqliteRepository, SiteProjectConfig } from '@instasite/shared';
import { SiteRenderer } from '@instasite/site-templates';
import { PersistentProjectStore } from '../lib/store';

// Import real route handlers from apps/pwa
import { POST as handleOtpPost, OPTIONS as handleOtpOptions } from '../app/api/auth/otp/route';
import {
  GET as handleSessionGet,
  OPTIONS as handleSessionOptions,
} from '../app/api/auth/session/route';
import { GET as handleSitesGet, OPTIONS as handleSitesOptions } from '../app/api/sites/route';
import {
  GET as handleSiteGetById,
  PUT as handleSitePutById,
  DELETE as handleSiteDeleteById,
  OPTIONS as handleSiteOptions,
} from '../app/api/sites/[id]/route';
import { POST as handleSitePublish, OPTIONS as handlePublishOptions } from '../app/api/sites/[id]/publish/route';
import { POST as handleCrawlPost, OPTIONS as handleCrawlOptions } from '../app/api/crawl/route';

function resolveStorageBaseDir(): string {
  if (process.env.STORAGE_BASE_DIR) return path.resolve(process.env.STORAGE_BASE_DIR);
  let dir = process.cwd();
  for (let i = 0; i < 4; i++) {
    const candidate = path.join(dir, 'storage', 'sites');
    if (fs.existsSync(candidate) || fs.existsSync(path.join(dir, 'pnpm-workspace.yaml'))) {
      return candidate;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return path.resolve(process.cwd(), 'storage/sites');
}

const testDbPath = path.resolve(process.cwd(), 'storage/test-e2e-flow.db');
const testOutboxPath = path.resolve(process.cwd(), 'storage/test-e2e-outbox.json');

// Global flag recording live crawl vs fixture for the final audit report
export let crawlExecutionResultType: 'live' | 'fixture' = 'live';

describe('Task 6.2: End-to-End Real Page Through Full Product Flow', () => {
  let server: http.Server;
  let serverUrl: string;
  let authToken: string;
  let testUserId: string;
  let crawledProjectId: string;
  let crawledConfig: SiteProjectConfig;

  let originalSiteConfig: string | null = null;
  const appwebinoConfigPath = path.join(resolveStorageBaseDir(), 'appwebino', 'site-config.json');

  before(async () => {
    // Backup original site-config if present to ensure clean isolation
    if (fs.existsSync(appwebinoConfigPath)) {
      originalSiteConfig = fs.readFileSync(appwebinoConfigPath, 'utf8');
    }

    // 1. Setup isolated database and dev SMS outbox for test
    process.env.SQLITE_DB_PATH = testDbPath;
    process.env.SMS_DEV_MODE = 'true';
    process.env.SMS_OUTBOX_PATH = testOutboxPath;
    delete process.env.CRAWL_MOCK; // Ensure CRAWL_MOCK is NOT set (never silent mock default)

    closeDb();
    if (fs.existsSync(testDbPath)) {
      try { fs.unlinkSync(testDbPath); } catch {}
    }
    if (fs.existsSync(testOutboxPath)) {
      try { fs.unlinkSync(testOutboxPath); } catch {}
    }

    const testRepo = new SqliteRepository(testDbPath);
    (globalThis as any).__instasite_sqlite_store__ = new PersistentProjectStore(testRepo);

    // 2. Start real Node HTTP server serving the apps/pwa API routes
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
          } else if (pathname === '/api/crawl') {
            if (method === 'OPTIONS') webResponse = await handleCrawlOptions(webRequest);
            else if (method === 'POST') webResponse = await handleCrawlPost(webRequest);
          } else if (pathname === '/api/sites') {
            if (method === 'OPTIONS') webResponse = await handleSitesOptions(webRequest);
            else if (method === 'GET') webResponse = await handleSitesGet(webRequest);
          } else if (pathname.endsWith('/publish')) {
            const sub = pathname.replace('/api/sites/', '').replace('/publish', '');
            const id = decodeURIComponent(sub);
            const paramsPromise = Promise.resolve({ id });
            if (method === 'OPTIONS') webResponse = await handlePublishOptions(webRequest);
            else if (method === 'POST') webResponse = await handleSitePublish(webRequest, { params: paramsPromise });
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
    // Restore original site-config for clean workspace state
    if (originalSiteConfig && fs.existsSync(appwebinoConfigPath)) {
      try { fs.writeFileSync(appwebinoConfigPath, originalSiteConfig, 'utf8'); } catch {}
    }
  });

  it('Step 1: Request OTP and verify dev outbox writes code', async () => {
    const testPhone = '09127778899';
    const res = await fetch(`${serverUrl}/api/auth/otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: testPhone }),
    });

    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.expiresInSeconds, 120);

    const outbox = getDevOutbox(testOutboxPath);
    const code = outbox.getLatestCode(testPhone);
    assert.ok(code, 'Expected OTP code in dev outbox file');
    assert.match(code, /^\d{6}$/, 'Expected 6-digit OTP code');

    // Verify OTP and establish session
    const verifyRes = await fetch(`${serverUrl}/api/auth/otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: testPhone, code }),
    });

    assert.strictEqual(verifyRes.status, 200);
    const verifyData = await verifyRes.json();
    assert.strictEqual(verifyData.success, true);
    assert.ok(verifyData.token, 'Expected session token');
    authToken = verifyData.token;
    testUserId = verifyData.user.id;

    // Verify authenticated session check
    const sessionRes = await fetch(`${serverUrl}/api/auth/session`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    assert.strictEqual(sessionRes.status, 200);
    const sessionData = await sessionRes.json();
    assert.strictEqual(sessionData.authenticated, true);
    assert.strictEqual(sessionData.user.phone, testPhone);
  });

  it('Step 2: Negative Crawler Error Handling — surfaces typed errors to caller', async () => {
    // Non-existent Instagram handle must surface HANDLE_NOT_FOUND (HTTP 404), never fake success
    const res = await fetch(`${serverUrl}/api/crawl`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ handle: 'non_existent_fake_handle_998877665544' }),
    });

    assert.strictEqual(res.status, 404);
    const errData = await res.json();
    assert.strictEqual(errData.success, false);
    assert.strictEqual(errData.code, 'HANDLE_NOT_FOUND');
    assert.ok(errData.error.includes('does not exist') || errData.error.includes('not found'));
  });

  it('Step 3: Real Crawl Pipeline against @appwebino → real SiteProjectConfig created', async () => {
    // Attempt live crawl first
    let res = await fetch(`${serverUrl}/api/crawl`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ handle: 'appwebino' }),
    });

    if (res.status === 429) {
      // Instagram rate-limited the live request: verify typed error is returned
      const rateLimitedData = await res.json();
      assert.strictEqual(rateLimitedData.code, 'RATE_LIMITED');
      console.warn('Live Instagram rate-limited crawl. Falling back to committed crawl fixture.');
      crawlExecutionResultType = 'fixture';

      // Fall back to committed crawl-cache fixture with explicit allowCacheFallback flag
      res = await fetch(`${serverUrl}/api/crawl`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ handle: 'appwebino', allowCacheFallback: true }),
      });
    } else {
      crawlExecutionResultType = 'live';
      console.log('Live Instagram crawl succeeded against real @appwebino profile.');
    }

    assert.strictEqual(res.status, 200);
    const crawlData = await res.json();
    assert.strictEqual(crawlData.success, true);
    assert.ok(crawlData.projectId, 'Expected projectId');
    crawledProjectId = crawlData.projectId;
    crawledConfig = crawlData.config;

    // ── Assertions on real SiteProjectConfig from crawl ──
    assert.strictEqual(crawledConfig.business.handle, 'appwebino');
    assert.ok(
      crawledConfig.business.name.includes('اپ وبینو') || crawledConfig.business.name.includes('appwebino'),
      `Expected real brand name, got: ${crawledConfig.business.name}`
    );
    assert.ok(crawledConfig.business.about && crawledConfig.business.about.length > 0, 'Expected non-empty bio text');

    // Local .webp assets verification
    assert.ok(
      crawledConfig.business.logo.startsWith('/storage/sites/appwebino/assets/') &&
      crawledConfig.business.logo.endsWith('.webp'),
      `Expected local WebP logo, got: ${crawledConfig.business.logo}`
    );
    assert.ok(
      crawledConfig.business.heroImage.startsWith('/storage/sites/appwebino/assets/') &&
      crawledConfig.business.heroImage.endsWith('.webp'),
      `Expected local WebP hero, got: ${crawledConfig.business.heroImage}`
    );

    // Assert every service image and gallery image is local .webp
    assert.ok(crawledConfig.business.services.length >= 10, 'Expected at least 10 service items from crawl');
    for (const svc of crawledConfig.business.services) {
      assert.ok(svc.image.startsWith('/storage/sites/appwebino/assets/'), `Service image must be local: ${svc.image}`);
      assert.ok(svc.image.endsWith('.webp'), `Service image must be .webp: ${svc.image}`);
    }
    for (const gal of crawledConfig.business.gallery) {
      assert.ok(gal.startsWith('/storage/sites/appwebino/assets/'), `Gallery image must be local: ${gal}`);
      assert.ok(gal.endsWith('.webp'), `Gallery image must be .webp: ${gal}`);
    }

    // Zero cdninstagram URLs anywhere in config
    const rawSerialized = JSON.stringify(crawledConfig);
    assert.strictEqual(rawSerialized.includes('cdninstagram.com'), false, 'Config must NOT contain cdninstagram URLs');
    assert.strictEqual(rawSerialized.includes('fbcdn.net'), false, 'Config must NOT contain fbcdn URLs');
  });

  it('Step 4: The site appears in GET /api/sites for the authenticated user', async () => {
    const res = await fetch(`${serverUrl}/api/sites`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });

    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.ok(Array.isArray(data.sites), 'Expected sites array');
    assert.ok(data.sites.length >= 1, 'Expected at least 1 site');

    const userSite = data.sites.find((s: any) => s.business?.handle === 'appwebino');
    assert.ok(userSite, 'Expected @appwebino in user sites list');
    assert.strictEqual(userSite.projectId, crawledProjectId);
    assert.strictEqual(userSite.ownerUserId, testUserId);
  });

  it('Step 5: Apply one studio change via the API (PUT /api/sites/:id)', async () => {
    const updatedTagline = 'استودیوی تخصصی طراحی وب‌اپلیکیشن و راهکارهای آنلاین';
    const modifiedConfig: SiteProjectConfig = {
      ...crawledConfig,
      business: {
        ...crawledConfig.business,
        tagline: updatedTagline,
      },
      design: {
        ...crawledConfig.design,
        paletteId: 'navy-silver',
        tokens: {
          ...crawledConfig.design.tokens,
          '--color-primary': '#0F2744',
        },
      },
    };

    const res = await fetch(`${serverUrl}/api/sites/${crawledProjectId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(modifiedConfig),
    });

    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.config.business.tagline, updatedTagline);
    assert.strictEqual(data.config.design.paletteId, 'navy-silver');
    crawledConfig = data.config;
  });

  it('Step 6: Publish via the API (POST /api/sites/:id/publish)', async () => {
    const res = await fetch(`${serverUrl}/api/sites/${crawledProjectId}/publish`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${authToken}`,
      },
    });

    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.site.publish.status, 'live');
    assert.ok(data.site.publish.publishedAt, 'Expected publishedAt timestamp');
  });

  it('Step 7: The renderer route serves the published site (assert real brand title + service count + studio change)', async () => {
    // 1. Verify published state in site-config.json on disk
    const diskPath = path.join(resolveStorageBaseDir(), 'appwebino', 'site-config.json');
    assert.ok(fs.existsSync(diskPath), `Expected site-config.json on disk at: ${diskPath}`);
    const diskContent = JSON.parse(fs.readFileSync(diskPath, 'utf8'));
    const diskConfig = diskContent.config || diskContent;

    assert.strictEqual(diskConfig.publish.status, 'live');
    assert.strictEqual(diskConfig.business.tagline, 'استودیوی تخصصی طراحی وب‌اپلیکیشن و راهکارهای آنلاین');

    // 2. Render static markup using SiteRenderer with the published config
    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(SiteRenderer, { config: diskConfig })
    );

    // Assert real brand title
    assert.ok(
      html.includes('اپ وبینو') || html.includes('appwebino'),
      'Rendered HTML must contain real brand name'
    );

    // Assert studio change is rendered
    assert.ok(
      html.includes('استودیوی تخصصی طراحی وب‌اپلیکیشن و راهکارهای آنلاین'),
      'Rendered HTML must contain the studio change tagline'
    );

    // Assert service count matches config
    const serviceCount = diskConfig.business.services.length;
    assert.ok(serviceCount >= 10, 'Expected at least 10 services');
    for (const svc of diskConfig.business.services) {
      assert.ok(
        html.includes(svc.title),
        `Rendered HTML must contain service title: ${svc.title}`
      );
    }

    // Zero sample data strings in rendered output
    assert.strictEqual(html.includes('doctor.jabbari'), false);
    assert.strictEqual(html.includes('cafe_nemooneh'), false);
  });
});
