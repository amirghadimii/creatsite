import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { SqliteRepository, closeDb, SiteProjectConfig } from '@instasite/shared';
import { PersistentProjectStore, store } from '../lib/store';

// Route Handlers under test
import { GET as handlePlansGet } from '../app/api/billing/plans/route';
import { POST as handleOrdersPost, GET as handleOrdersGet } from '../app/api/billing/orders/route';
import { POST as handlePayPost } from '../app/api/billing/pay/route';
import { GET as handleCallbackGet } from '../app/api/billing/callback/route';
import { GET as handleSiteEntitlementGet } from '../app/api/sites/[id]/entitlement/route';

const testDbPath = path.join(process.cwd(), 'storage', 'test-billing-routes.db');

describe('Task 5.3: Plans & Payment Gateway Mechanism', () => {
  let user1Token: string;
  let user1Id: string;
  let user2Token: string;
  let user2Id: string;
  const project1Id = 'proj_billing_user1_site';

  before(() => {
    process.env.SQLITE_DB_PATH = testDbPath;
    (process.env as any).NODE_ENV = 'test';

    closeDb();
    if (fs.existsSync(testDbPath)) {
      try { fs.unlinkSync(testDbPath); } catch {}
    }

    const testRepo = new SqliteRepository(testDbPath);
    (globalThis as any).__instasite_sqlite_store__ = new PersistentProjectStore(testRepo);

    // Create User 1
    const user1 = store.findOrCreateUserByPhone('09121111111');
    user1Id = user1.id;
    const session1 = store.createSession(user1.id);
    user1Token = session1.rawToken;

    // Create User 2
    const user2 = store.findOrCreateUserByPhone('09122222222');
    user2Id = user2.id;
    const session2 = store.createSession(user2.id);
    user2Token = session2.rawToken;

    // Create Site owned by User 1
    const siteConfig: SiteProjectConfig = {
      projectId: project1Id,
      ownerUserId: user1Id,
      tier: 'fast',
      business: {
        handle: 'siteone',
        vertical: 'beauty-clinic',
        name: 'کلینیک یک',
        tagline: 'زیبایی و پوست',
        brandTone: 'لوکس',
        logo: '/assets/logo.webp',
        heroImage: '/assets/hero.webp',
        phones: ['09121111111'],
        whatsapp: null,
        socials: { instagram: 'siteone' },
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
      studioMeta: { version: 1, lastEditedSection: null, undoAvailable: false, redoAvailable: false } as any,
      publish: {
        mode: 'subdomain',
        subdomain: 'siteone',
        customDomain: null,
        ownerPhone: null,
        consentAcceptedAt: null,
        status: 'draft',
      },
    };
    store.saveProject(siteConfig, user1Id);
  });

  after(() => {
    delete process.env.PLANS_CONFIG;
    delete process.env.PAYMENT_GATEWAY;
    (process.env as any).NODE_ENV = 'test';

    closeDb();
    if (fs.existsSync(testDbPath)) {
      try { fs.unlinkSync(testDbPath); } catch {}
    }
  });

  it('Plans API: returns plans with configured prices, unpriced plans are NOT purchasable', async () => {
    // Configure pro with 490000 Toman, business left unconfigured
    process.env.PLANS_CONFIG = JSON.stringify({
      pro: 490000,
    });

    const req = new Request('http://localhost:3000/api/billing/plans');
    const res = await handlePlansGet(req);
    assert.equal(res.status, 200);

    const data = await res.json();
    assert.ok(Array.isArray(data.plans));

    const pro = data.plans.find((p: any) => p.id === 'pro');
    assert.ok(pro);
    assert.equal(pro.priceToman, 490000);
    assert.equal(pro.purchasable, true);

    const business = data.plans.find((p: any) => p.id === 'business');
    assert.ok(business);
    assert.equal(business.priceToman, null);
    assert.equal(business.purchasable, false);
    assert.match(business.reasonNotPurchasable, /تنظیم نشده است/);
  });

  it('Negative: Unauthenticated order creation rejected with 401', async () => {
    const req = new Request('http://localhost:3000/api/billing/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectId: project1Id, planId: 'pro' }),
    });

    const res = await handleOrdersPost(req);
    assert.equal(res.status, 401);
  });

  it('Negative: Cannot create order for an unpurchasable plan (no configured price)', async () => {
    // business has no price configured
    const req = new Request('http://localhost:3000/api/billing/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${user1Token}`,
      },
      body: JSON.stringify({ projectId: project1Id, planId: 'business' }),
    });

    const res = await handleOrdersPost(req);
    assert.equal(res.status, 400);

    const data = await res.json();
    assert.equal(data.error, 'PLAN_NOT_PURCHASABLE');
  });

  it("Negative: Another user's site cannot be ordered (403 Forbidden)", async () => {
    // User 2 attempts to create an order for User 1's site
    const req = new Request('http://localhost:3000/api/billing/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${user2Token}`,
      },
      body: JSON.stringify({ projectId: project1Id, planId: 'pro' }),
    });

    const res = await handleOrdersPost(req);
    assert.equal(res.status, 403);
    const data = await res.json();
    assert.match(data.error, /مالک این وب‌سایت نیستید/);
  });

  it('Negative: Gateway-unconfigured pay fails loudly (payment gateway not configured)', async () => {
    delete process.env.PAYMENT_GATEWAY;

    // User 1 creates a valid order for pro
    const orderReq = new Request('http://localhost:3000/api/billing/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${user1Token}`,
      },
      body: JSON.stringify({ projectId: project1Id, planId: 'pro' }),
    });
    const orderRes = await handleOrdersPost(orderReq);
    assert.equal(orderRes.status, 201);
    const { order } = await orderRes.json();

    // Now try to initiate payment without gateway configured
    const payReq = new Request('http://localhost:3000/api/billing/pay', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${user1Token}`,
      },
      body: JSON.stringify({ orderId: order.id }),
    });

    const payRes = await handlePayPost(payReq);
    assert.equal(payRes.status, 503);
    const payData = await payRes.json();
    assert.equal(payData.error, 'GATEWAY_ERROR');
    assert.match(payData.message, /payment gateway not configured/);
  });

  it('Negative: Production mode + test gateway is strictly refused', async () => {
    process.env.PAYMENT_GATEWAY = 'test';
    (process.env as any).NODE_ENV = 'production';

    // Create order
    const orderReq = new Request('http://localhost:3000/api/billing/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${user1Token}`,
      },
      body: JSON.stringify({ projectId: project1Id, planId: 'pro' }),
    });
    const orderRes = await handleOrdersPost(orderReq);
    const { order } = await orderRes.json();

    const payReq = new Request('http://localhost:3000/api/billing/pay', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${user1Token}`,
      },
      body: JSON.stringify({ orderId: order.id }),
    });

    const payRes = await handlePayPost(payReq);
    assert.equal(payRes.status, 503);
    const payData = await payRes.json();
    assert.match(payData.message, /Test payment gateway cannot be used in production/);

    // Reset NODE_ENV to test
    (process.env as any).NODE_ENV = 'test';
  });

  it('Full round-trip with TEST gateway: create order → pay → callback → entitlement active', async () => {
    process.env.PAYMENT_GATEWAY = 'test';
    (process.env as any).NODE_ENV = 'test';

    // 1. Initial state: site has no active entitlement
    const initialEntReq = new Request(`http://localhost:3000/api/sites/${project1Id}/entitlement`, {
      headers: { Authorization: `Bearer ${user1Token}` },
    });
    const initialEntRes = await handleSiteEntitlementGet(initialEntReq, {
      params: Promise.resolve({ id: project1Id }),
    });
    assert.equal(initialEntRes.status, 200);
    const initialEntData = await initialEntRes.json();
    assert.equal(initialEntData.hasActiveEntitlement, false);
    assert.equal(initialEntData.entitlement, null);

    // 2. User 1 creates order for pro plan (amount 490000 Toman locked in from config)
    const orderReq = new Request('http://localhost:3000/api/billing/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${user1Token}`,
      },
      body: JSON.stringify({ projectId: project1Id, planId: 'pro' }),
    });
    const orderRes = await handleOrdersPost(orderReq);
    assert.equal(orderRes.status, 201);
    const { order } = await orderRes.json();
    assert.equal(order.status, 'pending_payment');
    assert.equal(order.amountToman, 490000);

    // 3. User 1 initiates payment
    const payReq = new Request('http://localhost:3000/api/billing/pay', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${user1Token}`,
      },
      body: JSON.stringify({ orderId: order.id }),
    });
    const payRes = await handlePayPost(payReq);
    assert.equal(payRes.status, 200);
    const payData = await payRes.json();
    assert.ok(payData.paymentUrl);
    assert.ok(payData.authority);

    // 4. Gateway calls payment callback
    const callbackUrl = `http://localhost:3000/api/billing/callback?authority=${encodeURIComponent(
      payData.authority
    )}&status=OK&amount=490000&format=json`;
    const cbReq = new Request(callbackUrl);
    const cbRes = await handleCallbackGet(cbReq);
    assert.equal(cbRes.status, 200);
    const cbData = await cbRes.json();

    assert.equal(cbData.success, true);
    assert.ok(cbData.entitlement);
    assert.equal(cbData.entitlement.planId, 'pro');
    assert.equal(cbData.entitlement.status, 'active');

    // 5. Verify order is marked paid in store
    const updatedOrder = store.getOrderById(order.id);
    assert.equal(updatedOrder?.status, 'paid');
    assert.ok(updatedOrder?.paidAt);
    assert.ok(updatedOrder?.gatewayRefId);

    // 6. Verify GET /api/sites/:id/entitlement now returns active entitlement
    const activeEntReq = new Request(`http://localhost:3000/api/sites/${project1Id}/entitlement`, {
      headers: { Authorization: `Bearer ${user1Token}` },
    });
    const activeEntRes = await handleSiteEntitlementGet(activeEntReq, {
      params: Promise.resolve({ id: project1Id }),
    });
    assert.equal(activeEntRes.status, 200);
    const activeEntData = await activeEntRes.json();

    assert.equal(activeEntData.hasActiveEntitlement, true);
    assert.ok(activeEntData.entitlement);
    assert.equal(activeEntData.entitlement.planId, 'pro');
    assert.equal(activeEntData.entitlement.status, 'active');
    assert.equal(activeEntData.entitlement.features.customDomainAllowed, true);
    assert.equal(activeEntData.plan.id, 'pro');
  });

  it('Negative: Callback with tampered/wrong amount does not activate entitlement', async () => {
    process.env.PAYMENT_GATEWAY = 'test';

    // 1. Create site 2 owned by user 1
    const project2Id = 'proj_billing_user1_site2';
    store.saveProject({
      projectId: project2Id,
      ownerUserId: user1Id,
      tier: 'fast',
      business: { handle: 'sitetwo' } as any,
      design: { template: 'classic' } as any,
      publish: {
        mode: 'subdomain',
        subdomain: 'sitetwo',
        customDomain: null,
        ownerPhone: null,
        consentAcceptedAt: null,
        status: 'draft',
      },
    } as any, user1Id);

    // 2. Create order for site 2
    const orderReq = new Request('http://localhost:3000/api/billing/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${user1Token}`,
      },
      body: JSON.stringify({ projectId: project2Id, planId: 'pro' }),
    });
    const orderRes = await handleOrdersPost(orderReq);
    const { order } = await orderRes.json();

    // 3. Initiate pay
    const payReq = new Request('http://localhost:3000/api/billing/pay', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${user1Token}`,
      },
      body: JSON.stringify({ orderId: order.id }),
    });
    const payRes = await handlePayPost(payReq);
    const { authority } = await payRes.json();

    // 4. Callback sends wrong amount (1000 instead of 490000)
    const tamperedCallbackUrl = `http://localhost:3000/api/billing/callback?authority=${encodeURIComponent(
      authority
    )}&status=OK&amount=1000&format=json`;
    const cbReq = new Request(tamperedCallbackUrl);
    const cbRes = await handleCallbackGet(cbReq);
    assert.equal(cbRes.status, 400);
    const cbData = await cbRes.json();
    assert.equal(cbData.success, false);

    // 5. Order is marked failed
    const failedOrder = store.getOrderById(order.id);
    assert.equal(failedOrder?.status, 'failed');

    // 6. Entitlement is NOT activated for site 2
    const activeEnt = store.getActiveEntitlementForProject(project2Id);
    assert.equal(activeEnt, null);
  });

  it('Idempotency: Replayed callback does not double-activate', async () => {
    process.env.PAYMENT_GATEWAY = 'test';

    // 1. Create site 3 owned by user 1
    const project3Id = 'proj_billing_user1_site3';
    store.saveProject({
      projectId: project3Id,
      ownerUserId: user1Id,
      tier: 'fast',
      business: { handle: 'sitethree' } as any,
      design: { template: 'classic' } as any,
      publish: {
        mode: 'subdomain',
        subdomain: 'sitethree',
        customDomain: null,
        ownerPhone: null,
        consentAcceptedAt: null,
        status: 'draft',
      },
    } as any, user1Id);

    // 2. Order + Pay
    const orderReq = new Request('http://localhost:3000/api/billing/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${user1Token}`,
      },
      body: JSON.stringify({ projectId: project3Id, planId: 'pro' }),
    });
    const { order } = await (await handleOrdersPost(orderReq)).json();

    const payReq = new Request('http://localhost:3000/api/billing/pay', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${user1Token}`,
      },
      body: JSON.stringify({ orderId: order.id }),
    });
    const { authority } = await (await handlePayPost(payReq)).json();

    // 3. First Callback Execution
    const firstCbUrl = `http://localhost:3000/api/billing/callback?authority=${encodeURIComponent(
      authority
    )}&status=OK&amount=490000&format=json`;
    const firstRes = await handleCallbackGet(new Request(firstCbUrl));
    assert.equal(firstRes.status, 200);
    const firstData = await firstRes.json();
    assert.equal(firstData.success, true);
    assert.ok(firstData.entitlement);
    const firstEntId = firstData.entitlement.id;

    // 4. Replay the exact same Callback
    const replayRes = await handleCallbackGet(new Request(firstCbUrl));
    assert.equal(replayRes.status, 200);
    const replayData = await replayRes.json();
    assert.equal(replayData.success, true);
    assert.equal(replayData.idempotent, true);
    assert.equal(replayData.entitlement.id, firstEntId);

    // 5. Ensure exactly ONE active entitlement exists for site 3
    const activeEnt = store.getActiveEntitlementForProject(project3Id);
    assert.equal(activeEnt?.id, firstEntId);
  });

  it('Negative: Non-owner cannot view site entitlement (403 Forbidden)', async () => {
    // User 2 attempts to query User 1's site entitlement
    const req = new Request(`http://localhost:3000/api/sites/${project1Id}/entitlement`, {
      headers: { Authorization: `Bearer ${user2Token}` },
    });
    const res = await handleSiteEntitlementGet(req, {
      params: Promise.resolve({ id: project1Id }),
    });
    assert.equal(res.status, 403);
    const data = await res.json();
    assert.match(data.error, /دسترسی به اطلاعات اشتراک این سایت را ندارید/);
  });
});
