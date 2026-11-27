const BASE_URL = 'https://creatsite-api.amir-ghadimiiiii.workers.dev';

async function test() {
  console.log(`Starting smoke tests against ${BASE_URL}...`);
  const results = [];

  async function check(name, fn) {
    try {
      const res = await fn();
      results.push({ name, pass: true, detail: res });
      console.log(`[PASS] ${name}: ${JSON.stringify(res).slice(0, 100)}`);
    } catch (err) {
      results.push({ name, pass: false, error: err.message });
      console.error(`[FAIL] ${name}: ${err.message}`);
    }
  }

  // 1. GET /api/admin/health
  await check('GET /api/admin/health', async () => {
    const res = await fetch(`${BASE_URL}/api/admin/health`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data.status !== 'healthy') throw new Error(`Unexpected status: ${data.status}`);
    return data;
  });

  // 2. GET /api/auth/session (unauthenticated)
  await check('GET /api/auth/session (unauth)', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/session`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data.authenticated !== false) throw new Error(`Expected authenticated: false, got ${JSON.stringify(data)}`);
    return data;
  });

  // 3. POST /api/auth/otp (request code)
  let debugCode = null;
  const testPhone = '09121234567';
  await check('POST /api/auth/otp (request)', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: testPhone }),
    });
    const data = await res.json();
    if (!res.ok && res.status !== 429) throw new Error(`HTTP ${res.status}: ${JSON.stringify(data)}`);
    if (data.debugCode) {
      debugCode = data.debugCode;
    }
    return data;
  });

  // 4. POST /api/auth/otp (verify code if debugCode received)
  let sessionToken = null;
  if (debugCode) {
    await check('POST /api/auth/otp (verify)', async () => {
      const res = await fetch(`${BASE_URL}/api/auth/otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: testPhone, code: debugCode }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data.token) throw new Error(`No token returned: ${JSON.stringify(data)}`);
      sessionToken = data.token;
      return { success: true, tokenPrefix: sessionToken.slice(0, 8) + '...' };
    });
  }

  // 5. GET /api/auth/session (authenticated)
  if (sessionToken) {
    await check('GET /api/auth/session (auth)', async () => {
      const res = await fetch(`${BASE_URL}/api/auth/session`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data.authenticated) throw new Error(`Expected authenticated: true`);
      return data;
    });
  }

  // 6. GET /api/sites (authenticated)
  if (sessionToken) {
    await check('GET /api/sites', async () => {
      const res = await fetch(`${BASE_URL}/api/sites`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      return { sitesCount: data.sites?.length || 0 };
    });
  }

  // 7. GET /api/sites/appwebino
  await check('GET /api/sites/appwebino', async () => {
    const res = await fetch(`${BASE_URL}/api/sites/appwebino`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return { hasBusiness: Boolean(data.business), name: data.business?.name };
  });

  // 8. POST /api/leads
  await check('POST /api/leads', async () => {
    const res = await fetch(`${BASE_URL}/api/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: 'crawl-appwebino-13493ed2',
        handle: 'appwebino',
        ownerName: 'Test Owner',
        ownerPhone: '09121234567',
        requestedAction: 'custom_domain',
        desiredDomain: 'appwebino.ir',
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return { leadId: data.lead?.id };
  });

  // 9. POST /api/bookings
  await check('POST /api/bookings', async () => {
    const res = await fetch(`${BASE_URL}/api/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: 'crawl-appwebino-13493ed2',
        customerName: 'Customer Test',
        customerPhone: '09129876543',
        selectedService: 'مشاوره سئو و طراحی',
        preferredTime: 'عصر',
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return { bookingId: data.booking?.id };
  });

  // 10. GET /api/plans
  await check('GET /api/plans', async () => {
    const res = await fetch(`${BASE_URL}/api/plans`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return { plansCount: data.plans?.length };
  });

  // 11. POST /api/crawl (cached @appwebino)
  await check('POST /api/crawl (cached @appwebino)', async () => {
    const res = await fetch(`${BASE_URL}/api/crawl`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handle: 'appwebino' }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return { success: data.success, source: data.source, projectId: data.projectId };
  });

  // 12. POST /api/crawl (uncached handle -> honest CRAWLER_REQUIRES_PERSISTENT_HOST)
  await check('POST /api/crawl (uncached handle)', async () => {
    const res = await fetch(`${BASE_URL}/api/crawl`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handle: 'random_uncached_brand_123' }),
    });
    const data = await res.json();
    if (res.status === 400 && data.code === 'CRAWLER_REQUIRES_PERSISTENT_HOST') {
      return { status: 400, code: data.code, handledHonest: true };
    }
    throw new Error(`Unexpected response: HTTP ${res.status} ${JSON.stringify(data)}`);
  });

  console.log('\n--- Summary ---');
  console.log(JSON.stringify(results, null, 2));
}

test();
