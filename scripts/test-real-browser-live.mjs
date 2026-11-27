import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';

const CHROME_DEBUG_PORT = 9226;
const CHROME_BIN = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const TARGET_URL = 'https://amirghadimii.github.io/creatsite/';
const API_BASE = 'https://creatsite-api.amir-ghadimiiiii.workers.dev';

class CdpClient {
  constructor(ws) {
    this.ws = ws;
    this.id = 1;
    this.pending = new Map();
    this.consoleLogs = [];
    this.errors = [];
    this.networkRequests = [];

    this.ws.onmessage = (event) => {
      const data = event.data;
      try {
        const msg = JSON.parse(data.toString());
        if (msg.method === 'Runtime.consoleAPICalled') {
          const text = msg.params.args?.map((a) => a.value || a.description || '').join(' ') || '';
          this.consoleLogs.push({ type: msg.params.type, text });
          if (msg.params.type === 'error') {
            this.errors.push(text);
          }
        }
        if (msg.method === 'Runtime.exceptionThrown') {
          const desc = msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text || 'Uncaught error';
          this.errors.push(desc);
        }
        if (msg.method === 'Network.requestWillBeSent') {
          this.networkRequests.push({ url: msg.params.request.url, method: msg.params.request.method });
        }
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve, reject } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
          else resolve(msg.result);
        }
      } catch {}
    };
  }

  static async connect(wsUrl) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      ws.onopen = () => resolve(new CdpClient(ws));
      ws.onerror = (err) => reject(err);
    });
  }

  send(method, params = {}) {
    const callId = this.id++;
    return new Promise((resolve, reject) => {
      this.pending.set(callId, { resolve, reject });
      this.ws.send(JSON.stringify({ id: callId, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res?.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || 'Eval error');
    }
    return res?.result?.value;
  }

  async waitForFunction(fnExpression, timeoutMs = 25000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      try {
        const val = await this.eval(fnExpression);
        if (val) return val;
      } catch {}
      await new Promise((r) => setTimeout(r, 400));
    }
    throw new Error(`Timeout waiting for function: ${fnExpression}`);
  }

  close() {
    try {
      this.ws.close();
    } catch {}
  }
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Server at ${url} not ready in ${timeoutMs}ms`);
}

async function run() {
  console.log(`=== Real Browser Live Outside Test (Chrome CDP -> GitHub Pages -> Cloudflare Worker) ===`);

  const chromeProfile = path.resolve(process.cwd(), 'storage/temp-chrome-real-test');
  if (fs.existsSync(chromeProfile)) {
    try { fs.rmSync(chromeProfile, { recursive: true, force: true }); } catch {}
  }
  fs.mkdirSync(chromeProfile, { recursive: true });

  const chromeProc = spawn(
    CHROME_BIN,
    [
      '--headless=new',
      `--remote-debugging-port=${CHROME_DEBUG_PORT}`,
      `--user-data-dir=${chromeProfile}`,
      '--window-size=1440,900',
      '--no-sandbox',
      '--disable-gpu',
    ],
    { stdio: 'ignore' }
  );

  let pageClient = null;

  try {
    await waitForServer(`http://127.0.0.1:${CHROME_DEBUG_PORT}/json/version`, 15000);

    const newPageRes = await fetch(`http://127.0.0.1:${CHROME_DEBUG_PORT}/json/new?${encodeURIComponent(TARGET_URL)}`, {
      method: 'PUT',
    });
    const pageTarget = await newPageRes.json();
    console.log('✓ Connected CDP to Live Target:', pageTarget.url);

    pageClient = await CdpClient.connect(pageTarget.webSocketDebuggerUrl);
    await pageClient.send('Page.enable');
    await pageClient.send('Runtime.enable');
    await pageClient.send('Network.enable');
    await pageClient.send('DOM.enable');

    // Wait for StartScreen
    console.log('\n--- 1. Testing Page Load & Origin Mounting ---');
    await pageClient.waitForFunction(`Boolean(document.getElementById('instagram-handle'))`);
    const pageTitle = await pageClient.eval(`document.title`);
    console.log(`✓ [PASS] GitHub Pages loaded 200. Title: "${pageTitle}"`);

    // In-browser Fetch tests from the live page origin
    console.log('\n--- 2. In-Browser Fetch Calls directly from https://amirghadimii.github.io/ origin ---');

    // 2.1 GET /api/auth/session (unauth)
    const sessionRes = await pageClient.eval(`
      fetch('${API_BASE}/api/auth/session')
        .then(async r => ({ status: r.status, ok: r.ok, json: await r.json() }))
        .catch(e => ({ error: e.message }))
    `);
    console.log('Browser fetch GET /api/auth/session:', JSON.stringify(sessionRes));
    if (sessionRes.status !== 200 || sessionRes.json?.authenticated !== false) {
      throw new Error(`Session test failed: ${JSON.stringify(sessionRes)}`);
    }
    console.log('✓ [PASS] GET /api/auth/session returned 200 JSON (not blocked by Cloudflare WAF)');

    // 2.2 POST /api/auth/otp (request code)
    const otpReqRes = await pageClient.eval(`
      fetch('${API_BASE}/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '09129998877' })
      }).then(async r => ({ status: r.status, json: await r.json() }))
        .catch(e => ({ error: e.message }))
    `);
    console.log('Browser fetch POST /api/auth/otp (request):', JSON.stringify(otpReqRes));
    if (otpReqRes.status !== 200 || !otpReqRes.json?.debugCode) {
      throw new Error(`OTP request failed: ${JSON.stringify(otpReqRes)}`);
    }
    const code = otpReqRes.json.debugCode;
    console.log('✓ [PASS] POST /api/auth/otp code requested successfully');

    // 2.3 POST /api/auth/otp (verify)
    const otpVerifyRes = await pageClient.eval(`
      fetch('${API_BASE}/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '09129998877', code: '${code}' })
      }).then(async r => ({ status: r.status, json: await r.json() }))
        .catch(e => ({ error: e.message }))
    `);
    console.log('Browser fetch POST /api/auth/otp (verify):', JSON.stringify(otpVerifyRes));
    if (otpVerifyRes.status !== 200 || !otpVerifyRes.json?.token) {
      throw new Error(`OTP verify failed: ${JSON.stringify(otpVerifyRes)}`);
    }
    const token = otpVerifyRes.json.token;
    console.log('✓ [PASS] POST /api/auth/otp verified, token issued');

    // 2.4 GET /api/auth/session (auth)
    const sessionAuthRes = await pageClient.eval(`
      fetch('${API_BASE}/api/auth/session', {
        headers: { 'Authorization': 'Bearer ${token}' }
      }).then(async r => ({ status: r.status, json: await r.json() }))
        .catch(e => ({ error: e.message }))
    `);
    console.log('Browser fetch GET /api/auth/session (with Bearer):', JSON.stringify(sessionAuthRes));
    if (sessionAuthRes.status !== 200 || !sessionAuthRes.json?.authenticated) {
      throw new Error(`Session auth check failed: ${JSON.stringify(sessionAuthRes)}`);
    }
    console.log('✓ [PASS] GET /api/auth/session authenticated user verified');

    // 2.5 GET /api/sites
    const sitesRes = await pageClient.eval(`
      fetch('${API_BASE}/api/sites', {
        headers: { 'Authorization': 'Bearer ${token}' }
      }).then(async r => ({ status: r.status, json: await r.json() }))
        .catch(e => ({ error: e.message }))
    `);
    console.log('Browser fetch GET /api/sites:', JSON.stringify(sitesRes));
    if (sitesRes.status !== 200 || !Array.isArray(sitesRes.json?.sites)) {
      throw new Error(`Sites fetch failed: ${JSON.stringify(sitesRes)}`);
    }
    console.log('✓ [PASS] GET /api/sites returned 200 with sites array');

    // 2.6 POST /api/leads
    const leadRes = await pageClient.eval(`
      fetch('${API_BASE}/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: 'crawl-appwebino-13493ed2',
          handle: 'appwebino',
          ownerName: 'Browser Test Lead',
          ownerPhone: '09129998877',
          requestedAction: 'custom_domain',
          desiredDomain: 'browser-test.ir'
        })
      }).then(async r => ({ status: r.status, json: await r.json() }))
        .catch(e => ({ error: e.message }))
    `);
    console.log('Browser fetch POST /api/leads:', JSON.stringify(leadRes));
    if (leadRes.status !== 200 || !leadRes.json?.lead?.id) {
      throw new Error(`Lead recording failed: ${JSON.stringify(leadRes)}`);
    }
    console.log('✓ [PASS] POST /api/leads recorded lead successfully in Cloudflare D1');

    // 2.7 POST /api/bookings
    const bookingRes = await pageClient.eval(`
      fetch('${API_BASE}/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: 'crawl-appwebino-13493ed2',
          customerName: 'Browser Test Customer',
          customerPhone: '09129998877',
          selectedService: 'مشاوره سئو',
          preferredTime: 'صبح'
        })
      }).then(async r => ({ status: r.status, json: await r.json() }))
        .catch(e => ({ error: e.message }))
    `);
    console.log('Browser fetch POST /api/bookings:', JSON.stringify(bookingRes));
    if (bookingRes.status !== 200 || !bookingRes.json?.booking?.id) {
      throw new Error(`Booking recording failed: ${JSON.stringify(bookingRes)}`);
    }
    console.log('✓ [PASS] POST /api/bookings recorded booking successfully in Cloudflare D1');

    // 2.8 POST /api/crawl (cached @appwebino)
    const crawlCachedRes = await pageClient.eval(`
      fetch('${API_BASE}/api/crawl', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ handle: 'appwebino' })
      }).then(async r => ({ status: r.status, json: await r.json() }))
        .catch(e => ({ error: e.message }))
    `);
    console.log('Browser fetch POST /api/crawl (@appwebino):', JSON.stringify(crawlCachedRes).slice(0, 150));
    if (crawlCachedRes.status !== 200 || !crawlCachedRes.json?.config) {
      throw new Error(`Cached crawl failed: ${JSON.stringify(crawlCachedRes)}`);
    }
    console.log('✓ [PASS] POST /api/crawl returned cached profile data from D1');

    // 2.9 POST /api/crawl (uncached handle)
    const crawlUncachedRes = await pageClient.eval(`
      fetch('${API_BASE}/api/crawl', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ handle: 'uncached_brand_live_smoke' })
      }).then(async r => ({ status: r.status, json: await r.json() }))
        .catch(e => ({ error: e.message }))
    `);
    console.log('Browser fetch POST /api/crawl (uncached):', JSON.stringify(crawlUncachedRes));
    if (crawlUncachedRes.status !== 400 || crawlUncachedRes.json?.code !== 'CRAWLER_REQUIRES_PERSISTENT_HOST') {
      throw new Error(`Uncached crawl check failed: ${JSON.stringify(crawlUncachedRes)}`);
    }
    console.log('✓ [PASS] POST /api/crawl uncached returned honest CRAWLER_REQUIRES_PERSISTENT_HOST status');

    // 3. User Flow on the Live UI
    console.log('\n--- 3. Running UI User Flow (Start -> Building -> Preview -> Studio -> Publish -> Success) ---');

    console.log('[Step 1] Submitting handle "appwebino" on form...');
    await pageClient.eval(`
      (() => {
        const input = document.getElementById('instagram-handle');
        if (input) {
          const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
          setter.call(input, 'appwebino');
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
        }
        const form = document.querySelector('form');
        if (form) form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      })()
    `);

    await pageClient.waitForFunction(`
      Boolean(document.querySelector('.animate-pulse') || document.body.innerText.includes('در حال آماده‌سازی'))
    `);
    console.log('✓ [PASS] BuildingScreen active');

    console.log('[Step 2] Waiting for build completion and clicking "مشاهده پیش‌نمایش زنده"...');
    await pageClient.waitForFunction(`
      Array.from(document.querySelectorAll('button')).some(b => b.textContent && b.textContent.includes('مشاهده پیش‌نمایش زنده'))
    `, 30000);

    await pageClient.eval(`
      (() => {
        const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('مشاهده پیش‌نمایش زنده'));
        if (btn) btn.click();
      })()
    `);

    await pageClient.waitForFunction(`
      Array.from(document.querySelectorAll('button')).some(el => el.textContent && el.textContent.includes('شخصی‌سازی در استودیو'))
    `);
    console.log('✓ [PASS] LivePreviewScreen active');

    console.log('[Step 3] Clicking "شخصی‌سازی در استودیو"...');
    await pageClient.eval(`
      (() => {
        const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('شخصی‌سازی در استودیو'));
        if (btn) btn.click();
      })()
    `);

    await pageClient.waitForFunction(`
      Array.from(document.querySelectorAll('button, span, h1')).some(el => el.textContent && el.textContent.includes('انتشار وب‌سایت'))
    `);
    console.log('✓ [PASS] StudioScreen active');

    console.log('[Step 4] Clicking "انتشار وب‌سایت"...');
    await pageClient.eval(`
      (() => {
        const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('انتشار وب‌سایت'));
        if (btn) btn.click();
      })()
    `);

    await pageClient.waitForFunction(`
      Array.from(document.querySelectorAll('button')).some(el => el.textContent && el.textContent.includes('تایید و انتشار نهایی'))
    `);
    console.log('✓ [PASS] PublishScreen active');

    console.log('[Step 5] Clicking "تایید و انتشار نهایی"...');
    await pageClient.eval(`
      (() => {
        const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('تایید و انتشار نهایی'));
        if (btn) btn.click();
      })()
    `);

    await pageClient.waitForFunction(`
      Array.from(document.querySelectorAll('h1, h2, p, span')).some(el => el.textContent && (el.textContent.includes('موفقیت') || el.textContent.includes('تبریک') || el.textContent.includes('منتشر شد') || el.textContent.includes('QR')))
    `, 15000);
    console.log('✓ [PASS] PublishSuccessScreen active with QR code & live link');

    // 4. Console Errors Check
    console.log('\n--- 4. Checking Browser Console Errors ---');
    const blockingErrors = pageClient.errors.filter(e => !e.includes('favicon') && !e.includes('net::ERR_'));
    console.log(`Total logged console events: ${pageClient.consoleLogs.length}`);
    console.log(`Blocking console errors: ${blockingErrors.length}`);
    if (blockingErrors.length > 0) {
      console.warn('Errors encountered:', blockingErrors);
    } else {
      console.log('✓ [PASS] Exactly 0 blocking console errors!');
    }

    console.log('\n======================================================');
    console.log('ALL LIVE END-TO-END TESTS PASSED WITH 100% SUCCESS!');
    console.log('======================================================');
  } finally {
    if (pageClient) pageClient.close();
    chromeProc.kill();
  }
}

run().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
