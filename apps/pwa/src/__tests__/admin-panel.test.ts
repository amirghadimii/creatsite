import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import {
  SqliteRepository,
  closeDb,
  SiteProjectConfig,
  getPlanById,
} from '@instasite/shared';
import { PersistentProjectStore, store } from '../lib/store';
import { _resetAdminLoggedState } from '../lib/admin-auth';

// Route Handlers under test
import { GET as handleAdminOverviewGet } from '../app/api/admin/overview/route';
import { GET as handleAdminUsersGet } from '../app/api/admin/users/route';
import { GET as handleAdminSitesGet } from '../app/api/admin/sites/route';
import { GET as handleAdminOrdersGet } from '../app/api/admin/orders/route';
import { POST as handleAdminUnpublishPost } from '../app/api/admin/sites/[id]/unpublish/route';
import { POST as handleAdminMarkPaidPost } from '../app/api/admin/orders/[id]/mark-paid/route';

const testDbPath = path.join(process.cwd(), 'storage', 'test-admin-routes.db');
const testStorageSitesDir = path.join(process.cwd(), 'storage', 'test-sites-admin');

describe('Task 7.1: Admin Panel (Owner Operations & Access Control)', () => {
  const adminPhone = '09129999999';
  const regularPhone = '09121111111';

  let adminUserId: string;
  let adminToken: string;
  let regularUserId: string;
  let regularToken: string;

  before(() => {
    process.env.SQLITE_DB_PATH = testDbPath;
    process.env.STORAGE_BASE_DIR = testStorageSitesDir;
    (process.env as any).NODE_ENV = 'test';

    closeDb();
    if (fs.existsSync(testDbPath)) {
      try { fs.unlinkSync(testDbPath); } catch {}
    }
    if (fs.existsSync(testStorageSitesDir)) {
      try { fs.rmSync(testStorageSitesDir, { recursive: true, force: true }); } catch {}
    }
    fs.mkdirSync(testStorageSitesDir, { recursive: true });

    const testRepo = new SqliteRepository(testDbPath);
    (globalThis as any).__instasite_sqlite_store__ = new PersistentProjectStore(testRepo);

    // 1. Create Regular User
    const regularUser = store.findOrCreateUserByPhone(regularPhone);
    regularUserId = regularUser.id;
    const sessionReg = store.createSession(regularUserId);
    regularToken = sessionReg.rawToken;

    // 2. Create Admin User
    const adminUser = store.findOrCreateUserByPhone(adminPhone);
    adminUserId = adminUser.id;
    const sessionAdm = store.createSession(adminUserId);
    adminToken = sessionAdm.rawToken;
  });

  after(() => {
    delete process.env.ADMIN_PHONES;
    delete process.env.STORAGE_BASE_DIR;
    closeDb();
    if (fs.existsSync(testDbPath)) {
      try { fs.unlinkSync(testDbPath); } catch {}
    }
    if (fs.existsSync(testStorageSitesDir)) {
      try { fs.rmSync(testStorageSitesDir, { recursive: true, force: true }); } catch {}
    }
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 1. Guard Negatives (Access Control)
  // ─────────────────────────────────────────────────────────────────────────────
  describe('1. Access Control & Guard Negatives', () => {
    it('Negative: Unset ADMIN_PHONES closes admin completely and logs once (returns 403 even for authenticated users)', async () => {
      delete process.env.ADMIN_PHONES;
      _resetAdminLoggedState();

      let loggedMessage = '';
      const originalWarn = console.warn;
      console.warn = (msg: string) => {
        loggedMessage = msg;
      };

      try {
        const req = new Request('http://localhost:3000/api/admin/overview', {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        const res = await handleAdminOverviewGet(req);
        assert.equal(res.status, 403, 'Must return 403 Forbidden when ADMIN_PHONES is unset');
        const data = await res.json();
        assert.equal(data.code, 'FORBIDDEN');
        assert.ok(
          loggedMessage.includes('ADMIN_PHONES is unset or empty'),
          'Expected single startup log warning about closed admin'
        );
      } finally {
        console.warn = originalWarn;
      }
    });

    it('Negative: Unauthenticated request (no session token) returns 401 Unauthorized', async () => {
      process.env.ADMIN_PHONES = adminPhone;

      const req = new Request('http://localhost:3000/api/admin/overview', {
        headers: {},
      });
      const res = await handleAdminOverviewGet(req);
      assert.equal(res.status, 401, 'Must return 401 when no session provided');
      const data = await res.json();
      assert.equal(data.code, 'UNAUTHORIZED');
    });

    it('Negative: Authenticated non-admin user gets 403 Forbidden', async () => {
      process.env.ADMIN_PHONES = adminPhone;

      const req = new Request('http://localhost:3000/api/admin/overview', {
        headers: { Authorization: `Bearer ${regularToken}` },
      });
      const res = await handleAdminOverviewGet(req);
      assert.equal(res.status, 403, 'Must return 403 for user not in allowlist');
      const data = await res.json();
      assert.equal(data.code, 'FORBIDDEN');
    });

    it('Allowlist parsing: Normalizes Persian digits, spaces, and international prefixes (+98)', async () => {
      // Allowlist with Persian numerals and spaces
      process.env.ADMIN_PHONES = '۰۹۱۲۹۹۹۹۹۹۹, +989351234567';

      const req = new Request('http://localhost:3000/api/admin/overview', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const res = await handleAdminOverviewGet(req);
      assert.equal(res.status, 200, 'Must admit admin after Persian digit normalization');
    });

    it('All /api/admin/* endpoints enforce the guard strictly', async () => {
      process.env.ADMIN_PHONES = adminPhone;

      const endpoints = [
        () => handleAdminUsersGet(new Request('http://localhost:3000/api/admin/users')),
        () => handleAdminSitesGet(new Request('http://localhost:3000/api/admin/sites')),
        () => handleAdminOrdersGet(new Request('http://localhost:3000/api/admin/orders')),
        () =>
          handleAdminUnpublishPost(
            new Request('http://localhost:3000/api/admin/sites/site1/unpublish', { method: 'POST' }),
            { params: Promise.resolve({ id: 'site1' }) }
          ),
        () =>
          handleAdminMarkPaidPost(
            new Request('http://localhost:3000/api/admin/orders/ord1/mark-paid', { method: 'POST' }),
            { params: Promise.resolve({ id: 'ord1' }) }
          ),
      ];

      for (const call of endpoints) {
        const res = await call();
        assert.equal(res.status, 401, 'Endpoint must return 401 without auth');
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 2. Overview Counts & Seeded Data Verification
  // ─────────────────────────────────────────────────────────────────────────────
  describe('2. Overview Counts & Metrics against Seeded Data', () => {
    before(() => {
      process.env.ADMIN_PHONES = adminPhone;

      // Remove initial demo project so counts strictly reflect seeded data
      store.deleteProject('demo-doctor-jabbari');

      // Seed another user (total 3 users: regular, admin, user3)
      const user3 = store.findOrCreateUserByPhone('09123333333');

      // Seed 3 Sites: 2 Live, 1 Draft
      const makeSiteConfig = (id: string, handle: string, status: 'draft' | 'live', ownerId: string): SiteProjectConfig => ({
        projectId: id,
        ownerUserId: ownerId,
        tier: 'fast',
        business: {
          handle,
          vertical: 'beauty-clinic',
          name: `کلینیک ${handle}`,
          tagline: 'توضیحات تست',
          brandTone: 'لوکس',
          logo: '/logo.webp',
          heroImage: '/hero.webp',
          phones: ['09121111111'],
          whatsapp: null,
          socials: { instagram: handle },
          addresses: [],
          services: [],
          gallery: [],
          faqs: [],
        },
        design: {
          template: 'modern',
          paletteId: 'navy-silver',
          tokens: {
            '--color-primary': '#0F2744',
            '--color-secondary': '#8A99AD',
            '--color-bg': '#F5F7FA',
            '--color-surface': '#FFFFFF',
            '--color-text': '#0A141E',
          },
        },
        sectionsOrder: [],
        studioMeta: { aiEditsUsed: 0, aiEditsLimit: 3, showAppwebinoBadge: true },
        publish: {
          mode: 'subdomain',
          subdomain: handle,
          customDomain: null,
          ownerPhone: '09121111111',
          consentAcceptedAt: new Date().toISOString(),
          status,
          publishedAt: status === 'live' ? new Date().toISOString() : null,
          publicUrl: status === 'live' ? `https://${handle}.pwacreat.ir` : null,
        },
      });

      store.saveProject(makeSiteConfig('proj_live_1', 'liveclinic1', 'live', regularUserId), regularUserId);
      store.saveProject(makeSiteConfig('proj_live_2', 'liveclinic2', 'live', user3.id), user3.id);
      store.saveProject(makeSiteConfig('proj_draft_1', 'draftclinic1', 'draft', regularUserId), regularUserId);

      // Seed Orders:
      // - 2 Paid: 1,500,000 + 2,000,000 = 3,500,000 Toman
      // - 1 Pending: 1,000,000 Toman
      // - 1 Failed: 500,000 Toman
      const now = new Date().toISOString();
      store.createOrder({
        id: 'ord_paid_1',
        userId: regularUserId,
        projectId: 'proj_live_1',
        planId: 'business',
        amountToman: 1500000,
        status: 'paid',
        gateway: 'zarinpal',
        gatewayAuthority: 'auth_1',
        gatewayRefId: 'ref_1',
        errorMessage: null,
        paidAt: now,
        expiresAt: null,
      });

      store.createOrder({
        id: 'ord_paid_2',
        userId: user3.id,
        projectId: 'proj_live_2',
        planId: 'pro',
        amountToman: 2000000,
        status: 'paid',
        gateway: 'zibal',
        gatewayAuthority: 'auth_2',
        gatewayRefId: 'ref_2',
        errorMessage: null,
        paidAt: now,
        expiresAt: null,
      });

      store.createOrder({
        id: 'ord_pending_1',
        userId: regularUserId,
        projectId: 'proj_draft_1',
        planId: 'starter',
        amountToman: 1000000,
        status: 'pending_payment',
        gateway: null,
        gatewayAuthority: null,
        gatewayRefId: null,
        errorMessage: null,
        paidAt: null,
        expiresAt: null,
      });

      store.createOrder({
        id: 'ord_failed_1',
        userId: user3.id,
        projectId: 'proj_live_2',
        planId: 'business',
        amountToman: 500000,
        status: 'failed',
        gateway: 'zarinpal',
        gatewayAuthority: 'auth_failed',
        gatewayRefId: null,
        errorMessage: 'User cancelled',
        paidAt: null,
        expiresAt: null,
      });

      // Seed 2 Active Entitlements
      store.createEntitlement({
        id: 'ent_1',
        userId: regularUserId,
        projectId: 'proj_live_1',
        planId: 'business',
        orderId: 'ord_paid_1',
        status: 'active',
        featuresJson: JSON.stringify({ customDomainAllowed: true, maxSites: 3, badgeRemoval: true }),
        startsAt: now,
        expiresAt: null,
      });

      store.createEntitlement({
        id: 'ent_2',
        userId: user3.id,
        projectId: 'proj_live_2',
        planId: 'pro',
        orderId: 'ord_paid_2',
        status: 'active',
        featuresJson: JSON.stringify({ customDomainAllowed: true, maxSites: 5, badgeRemoval: true }),
        startsAt: now,
        expiresAt: null,
      });
    });

    it('GET /api/admin/overview: Returns exact counts and revenue sum in Toman', async () => {
      const req = new Request('http://localhost:3000/api/admin/overview', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const res = await handleAdminOverviewGet(req);
      assert.equal(res.status, 200);
      const data = await res.json();

      assert.equal(data.success, true);
      // Users: regular + admin + user3 = 3
      assert.equal(data.users.total, 3, 'Expected 3 total users');

      // Sites: 2 live, 1 draft = 3
      assert.equal(data.sites.live, 2, 'Expected 2 live sites');
      assert.equal(data.sites.draft, 1, 'Expected 1 draft site');
      assert.equal(data.sites.total, 3, 'Expected 3 total sites');

      // Orders: 2 paid, 1 pending, 1 failed = 4 total
      assert.equal(data.orders.paid, 2, 'Expected 2 paid orders');
      assert.equal(data.orders.pending_payment, 1, 'Expected 1 pending order');
      assert.equal(data.orders.failed, 1, 'Expected 1 failed order');
      assert.equal(data.orders.total, 4, 'Expected 4 total orders');

      // Entitlements: 2 active
      assert.equal(data.activeEntitlements.total, 2, 'Expected 2 active entitlements');

      // Revenue: 1,500,000 + 2,000,000 = 3,500,000 Toman
      assert.equal(data.revenue.totalToman, 3500000, 'Expected 3,500,000 Toman revenue');
    });

    it('GET /api/admin/users: Returns paginated list with site counts per user', async () => {
      const req = new Request('http://localhost:3000/api/admin/users?page=1&pageSize=10', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const res = await handleAdminUsersGet(req);
      assert.equal(res.status, 200);
      const data = await res.json();

      assert.equal(data.success, true);
      assert.equal(data.users.length, 3);
      assert.equal(data.pagination.total, 3);

      const reg = data.users.find((u: any) => u.phone === regularPhone);
      assert.ok(reg);
      assert.equal(reg.siteCount, 2, 'regularUser owns proj_live_1 and proj_draft_1');
    });

    it('GET /api/admin/sites: Filters by status and handle', async () => {
      // 1. Filter by status=live
      const reqLive = new Request('http://localhost:3000/api/admin/sites?status=live', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const resLive = await handleAdminSitesGet(reqLive);
      const dataLive = await resLive.json();
      assert.equal(dataLive.sites.length, 2);
      assert.ok(dataLive.sites.every((s: any) => s.status === 'live'));

      // 2. Filter by handle query
      const reqQuery = new Request('http://localhost:3000/api/admin/sites?handle=liveclinic1', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const resQuery = await handleAdminSitesGet(reqQuery);
      const dataQuery = await resQuery.json();
      assert.equal(dataQuery.sites.length, 1);
      assert.equal(dataQuery.sites[0].handle, 'liveclinic1');
    });

    it('GET /api/admin/orders: Filters by order status', async () => {
      const req = new Request('http://localhost:3000/api/admin/orders?status=pending_payment', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const res = await handleAdminOrdersGet(req);
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.orders.length, 1);
      assert.equal(data.orders[0].id, 'ord_pending_1');
      assert.equal(data.orders[0].status, 'pending_payment');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 3. Mark-Paid Action (Offline Payments via Shared Path & Idempotency)
  // ─────────────────────────────────────────────────────────────────────────────
  describe('3. POST /api/admin/orders/:id/mark-paid', () => {
    const offlineOrderId = 'ord_offline_test';

    before(() => {
      process.env.ADMIN_PHONES = adminPhone;

      // Seed pending offline order
      store.createOrder({
        id: offlineOrderId,
        userId: regularUserId,
        projectId: 'proj_draft_1',
        planId: 'business',
        amountToman: 1800000,
        status: 'pending_payment',
        gateway: null,
        gatewayAuthority: null,
        gatewayRefId: null,
        errorMessage: null,
        paidAt: null,
        expiresAt: null,
      });
    });

    it('Manually confirms offline payment: updates order, creates entitlement via shared path with admin metadata', async () => {
      const req = new Request(`http://localhost:3000/api/admin/orders/${offlineOrderId}/mark-paid`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const res = await handleAdminMarkPaidPost(req, {
        params: Promise.resolve({ id: offlineOrderId }),
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.success, true);
      assert.equal(data.order.status, 'paid');
      assert.equal(data.order.gateway, 'admin-manual');
      assert.ok(data.order.paidAt);
      assert.ok(data.order.gatewayRefId?.startsWith(`admin_manual_${adminUserId}_`));

      // Entitlement verification
      assert.ok(data.entitlement, 'Entitlement must be returned');
      assert.equal(data.entitlement.status, 'active');
      assert.equal(data.entitlement.orderId, offlineOrderId);

      // Verify metadata snapshot inside featuresJson
      const parsedFeatures = JSON.parse(data.entitlement.featuresJson);
      assert.equal(parsedFeatures._meta.source, 'admin-manual');
      assert.equal(parsedFeatures._meta.adminUserId, adminUserId);
      assert.ok(parsedFeatures._meta.fulfilledAt);

      // Verify persistent SQLite DB state
      const dbOrder = store.getOrderById(offlineOrderId);
      assert.equal(dbOrder?.status, 'paid');
      const dbEntitlement = store.getEntitlementByOrderId(offlineOrderId);
      assert.ok(dbEntitlement);
      assert.equal(dbEntitlement?.status, 'active');
    });

    it('Idempotent on repeat: Repeated confirmation does not duplicate entitlement', async () => {
      const req = new Request(`http://localhost:3000/api/admin/orders/${offlineOrderId}/mark-paid`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const res = await handleAdminMarkPaidPost(req, {
        params: Promise.resolve({ id: offlineOrderId }),
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.success, true);
      assert.equal(data.idempotent, true, 'Subsequent confirmation must be flagged as idempotent');

      // Verify no extra entitlements were inserted
      const dbEntitlements = store.getEntitlementByOrderId(offlineOrderId);
      assert.ok(dbEntitlements);
      assert.equal(dbEntitlements?.orderId, offlineOrderId);
    });

    it('Negative: Non-existent order returns 404', async () => {
      const req = new Request('http://localhost:3000/api/admin/orders/non_existent_9999/mark-paid', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const res = await handleAdminMarkPaidPost(req, {
        params: Promise.resolve({ id: 'non_existent_9999' }),
      });
      assert.equal(res.status, 404);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 4. Unpublish Action (Sets publish.status back to draft & renderer stops serving)
  // ─────────────────────────────────────────────────────────────────────────────
  describe('4. POST /api/admin/sites/:id/unpublish', () => {
    const unpublishSiteId = 'proj_to_unpublish';
    const unpublishHandle = 'unpublish_test_site';

    before(() => {
      process.env.ADMIN_PHONES = adminPhone;

      // Seed a live site
      const siteConfig: SiteProjectConfig = {
        projectId: unpublishSiteId,
        ownerUserId: regularUserId,
        tier: 'fast',
        business: {
          handle: unpublishHandle,
          vertical: 'beauty-clinic',
          name: 'کلینیک آزمایشی لغو انتشار',
          tagline: 'تست رندرینگ',
          brandTone: 'پزشکی',
          logo: '/assets/logo.webp',
          heroImage: '/assets/hero.webp',
          phones: ['09121111111'],
          whatsapp: null,
          socials: { instagram: unpublishHandle },
          addresses: [],
          services: [],
          gallery: [],
          faqs: [],
        },
        design: {
          template: 'modern',
          paletteId: 'navy-silver',
          tokens: {
            '--color-primary': '#0F2744',
            '--color-secondary': '#8A99AD',
            '--color-bg': '#F5F7FA',
            '--color-surface': '#FFFFFF',
            '--color-text': '#0A141E',
          },
        },
        sectionsOrder: [],
        studioMeta: { aiEditsUsed: 0, aiEditsLimit: 3, showAppwebinoBadge: true },
        publish: {
          mode: 'subdomain',
          subdomain: unpublishHandle,
          customDomain: null,
          ownerPhone: '09121111111',
          consentAcceptedAt: new Date().toISOString(),
          status: 'live',
          publishedAt: new Date().toISOString(),
          publicUrl: `https://${unpublishHandle}.pwacreat.ir`,
        },
      };

      store.saveProject(siteConfig, regularUserId);

      // Create disk files to simulate published renderer state
      const siteDir = path.join(testStorageSitesDir, unpublishHandle);
      const publishedDir = path.join(siteDir, 'published');
      fs.mkdirSync(publishedDir, { recursive: true });

      fs.writeFileSync(
        path.join(siteDir, 'site-config.json'),
        JSON.stringify({ config: siteConfig, sourceHandle: unpublishHandle }, null, 2),
        'utf8'
      );
      fs.writeFileSync(path.join(publishedDir, 'index.html'), '<html><body>Live Site</body></html>', 'utf8');
    });

    it('Unpublish site: Flips publish.status back to draft in DB and on disk so renderer stops serving it as live', async () => {
      const req = new Request(`http://localhost:3000/api/admin/sites/${unpublishSiteId}/unpublish`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const res = await handleAdminUnpublishPost(req, {
        params: Promise.resolve({ id: unpublishSiteId }),
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.success, true);
      assert.equal(data.site.publish.status, 'draft');

      // 1. Verify SQLite DB state
      const dbProject = store.getProject(unpublishSiteId);
      assert.ok(dbProject);
      assert.equal(dbProject?.publish.status, 'draft');
      const projectRecord = store.getRepository().getProjectRecord(unpublishSiteId);
      assert.equal(projectRecord?.status, 'draft');

      // 2. Verify disk state
      const diskConfigPath = path.join(testStorageSitesDir, unpublishHandle, 'site-config.json');
      assert.ok(fs.existsSync(diskConfigPath));
      const diskConfig = JSON.parse(fs.readFileSync(diskConfigPath, 'utf8'));
      assert.equal(diskConfig.config.publish.status, 'draft', 'Disk config must reflect draft status');

      // 3. Verify published folder was cleaned up so static renderer stops serving live HTML
      const publishedDir = path.join(testStorageSitesDir, unpublishHandle, 'published');
      assert.equal(fs.existsSync(publishedDir), false, 'Published static directory must be cleared');
    });

    it('Negative: Non-existent site returns 404', async () => {
      const req = new Request('http://localhost:3000/api/admin/sites/non_existent_site_404/unpublish', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const res = await handleAdminUnpublishPost(req, {
        params: Promise.resolve({ id: 'non_existent_site_404' }),
      });
      assert.equal(res.status, 404);
    });
  });
});
