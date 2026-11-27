import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  getPlans,
  getPlanById,
  BASE_PLANS,
  getPaymentGateway,
  TestPaymentGateway,
  UnconfiguredPaymentGateway,
} from './index.js';

describe('Billing Plans Model (Task 5.3)', () => {
  const originalEnv = process.env.PLANS_CONFIG;

  beforeEach(() => {
    delete process.env.PLANS_CONFIG;
  });

  afterEach(() => {
    if (originalEnv !== undefined) {
      process.env.PLANS_CONFIG = originalEnv;
    } else {
      delete process.env.PLANS_CONFIG;
    }
  });

  it('contains base plans without hardcoded prices', () => {
    const plans = getPlans();
    assert.equal(plans.length, Object.keys(BASE_PLANS).length);

    for (const plan of plans) {
      // Per Task 5.3: Prices must come ONLY from config; zero hardcoded prices
      assert.equal(plan.priceToman, null);
      assert.equal(plan.purchasable, false);
      assert.match(plan.reasonNotPurchasable || '', /تنظیم نشده است/);
    }
  });

  it('loads prices from PLANS_CONFIG env and marks priced plans purchasable', () => {
    process.env.PLANS_CONFIG = JSON.stringify({
      pro: 490000,
      business: 1200000,
    });

    const plans = getPlans();
    const pro = plans.find((p) => p.id === 'pro');
    const business = plans.find((p) => p.id === 'business');
    const starter = plans.find((p) => p.id === 'starter');

    assert.ok(pro);
    assert.equal(pro.priceToman, 490000);
    assert.equal(pro.purchasable, true);
    assert.equal(pro.limits.customDomainAllowed, true);

    assert.ok(business);
    assert.equal(business.priceToman, 1200000);
    assert.equal(business.purchasable, true);
    assert.equal(business.limits.maxSites, 5);

    // Starter was not given a price in config -> exists but not purchasable
    assert.ok(starter);
    assert.equal(starter.priceToman, null);
    assert.equal(starter.purchasable, false);
  });

  it('handles explicit config override without touching env', () => {
    const pro = getPlanById('pro', { pro: { priceToman: 350000 } });
    assert.ok(pro);
    assert.equal(pro.priceToman, 350000);
    assert.equal(pro.purchasable, true);

    const business = getPlanById('business', { pro: { priceToman: 350000 } });
    assert.ok(business);
    assert.equal(business.priceToman, null);
    assert.equal(business.purchasable, false);
  });
});

describe('Payment Gateway Interface & Adapters (Task 5.3)', () => {
  const originalGateway = process.env.PAYMENT_GATEWAY;
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    delete process.env.PAYMENT_GATEWAY;
    process.env.NODE_ENV = 'test';
  });

  afterEach(() => {
    if (originalGateway !== undefined) {
      process.env.PAYMENT_GATEWAY = originalGateway;
    } else {
      delete process.env.PAYMENT_GATEWAY;
    }
    process.env.NODE_ENV = originalNodeEnv;
  });

  it('fails loudly when PAYMENT_GATEWAY is unset (payment gateway not configured)', async () => {
    const gateway = getPaymentGateway();
    assert.equal(gateway.id, 'unconfigured');

    await assert.rejects(
      async () => {
        await gateway.createPayment({
          orderId: 'ord_1',
          amountToman: 500000,
          description: 'Test purchase',
          callbackUrl: 'http://localhost:3000/api/billing/callback',
        });
      },
      /payment gateway not configured/
    );
  });

  it('TEST gateway round-trip succeeds with valid parameters in test mode', async () => {
    process.env.PAYMENT_GATEWAY = 'test';
    const gateway = getPaymentGateway();
    assert.equal(gateway.id, 'test');

    const paymentResult = await gateway.createPayment({
      orderId: 'ord_123',
      amountToman: 490000,
      description: 'Pro Plan',
      callbackUrl: 'http://localhost:3000/api/billing/callback',
    });

    assert.ok(paymentResult.authority.startsWith('test_auth_ord_123'));
    assert.ok(paymentResult.paymentUrl.includes(paymentResult.authority));

    // Verify payment
    const verifyResult = await gateway.verifyPayment({
      authority: paymentResult.authority,
      amountToman: 490000,
      gatewayCallbackParams: {
        authority: paymentResult.authority,
        status: 'OK',
        amount: '490000',
      },
    });

    assert.equal(verifyResult.success, true);
    assert.ok(verifyResult.refId?.startsWith('test_ref_'));
    assert.equal(verifyResult.verifiedAmountToman, 490000);
  });

  it('TEST gateway rejects callback when amount is tampered / mismatched', async () => {
    process.env.PAYMENT_GATEWAY = 'test';
    const gateway = getPaymentGateway();

    const verifyResult = await gateway.verifyPayment({
      authority: 'test_auth_999',
      amountToman: 490000,
      gatewayCallbackParams: {
        authority: 'test_auth_999',
        status: 'OK',
        amount: '1000', // Tampered amount
      },
    });

    assert.equal(verifyResult.success, false);
    assert.match(verifyResult.error || '', /Callback amount mismatch/);
  });

  it('TEST gateway rejects callback when status is not OK / cancelled', async () => {
    process.env.PAYMENT_GATEWAY = 'test';
    const gateway = getPaymentGateway();

    const verifyResult = await gateway.verifyPayment({
      authority: 'test_auth_999',
      amountToman: 490000,
      gatewayCallbackParams: {
        authority: 'test_auth_999',
        status: 'NOK',
      },
    });

    assert.equal(verifyResult.success, false);
    assert.match(verifyResult.error || '', /cancelled or rejected/);
  });

  it('strictly refuses TEST gateway in production mode (NODE_ENV=production)', () => {
    process.env.NODE_ENV = 'production';
    process.env.PAYMENT_GATEWAY = 'test';

    assert.throws(
      () => {
        getPaymentGateway();
      },
      /Test payment gateway cannot be used in production/
    );

    assert.throws(
      () => {
        new TestPaymentGateway();
      },
      /Test payment gateway cannot be used in production/
    );
  });

  it('fails loudly if real gateway is requested without merchant credentials', async () => {
    process.env.PAYMENT_GATEWAY = 'zarinpal';
    delete process.env.ZARINPAL_MERCHANT_ID;

    const gateway = getPaymentGateway();
    await assert.rejects(
      async () => {
        await gateway.createPayment({
          orderId: 'ord_1',
          amountToman: 100000,
          description: 'Test',
          callbackUrl: 'http://localhost/callback',
        });
      },
      /ZARINPAL_MERCHANT_ID is missing/
    );
  });
});
