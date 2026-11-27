import http from 'node:http';
import { spawn, ChildProcess } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';

// Configuration
const PWA_PORT = 3005;
const FRONTEND_PORT = 5173;
const CHROME_DEBUG_PORT = 9222;
const TEST_PHONE = '09123456789';
const CHROME_BIN = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const screenshotsDir = path.resolve(process.cwd(), 'docs/screenshots');
const artifactDir = 'C:\\Users\\Ghadimi\\.gemini\\antigravity\\brain\\19d8c243-9ff6-4f7c-84ef-a318e8cc6959';

if (!fs.existsSync(screenshotsDir)) {
  fs.mkdirSync(screenshotsDir, { recursive: true });
}

function getLatestOtpFromOutbox(outboxPath: string, targetPhone: string): string | null {
  if (!fs.existsSync(outboxPath)) return null;
  try {
    const raw = fs.readFileSync(outboxPath, 'utf8');
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return null;
    const match = list.filter((e: any) => e.phone === targetPhone).pop();
    return match?.code || null;
  } catch {
    return null;
  }
}

class CdpClient {
  private ws!: WebSocket;
  private id = 1;
  private pending = new Map<number, { resolve: (res: any) => void; reject: (err: any) => void }>();

  static async connect(wsUrl: string): Promise<CdpClient> {
    const client = new CdpClient();
    await new Promise<void>((resolve, reject) => {
      client.ws = new WebSocket(wsUrl);
      client.ws.onopen = () => resolve();
      client.ws.onerror = (e) => reject(e);
      client.ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data.toString());
          if (msg.id && client.pending.has(msg.id)) {
            const { resolve, reject } = client.pending.get(msg.id)!;
            client.pending.delete(msg.id);
            if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
            else resolve(msg.result);
          }
        } catch {}
      };
    });
    return client;
  }

  send(method: string, params: Record<string, any> = {}): Promise<any> {
    const callId = this.id++;
    return new Promise((resolve, reject) => {
      this.pending.set(callId, { resolve, reject });
      this.ws.send(JSON.stringify({ id: callId, method, params }));
    });
  }

  async eval(expression: string): Promise<any> {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    return res?.result?.value;
  }

  async waitForFunction(fnExpression: string, timeoutMs = 15000): Promise<any> {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      try {
        const val = await this.eval(fnExpression);
        if (val) return val;
      } catch {}
      await new Promise((r) => setTimeout(r, 300));
    }
    throw new Error(`Timeout waiting for function: ${fnExpression}`);
  }

  async captureScreenshot(outputPath: string): Promise<void> {
    const res = await this.send('Page.captureScreenshot', { format: 'png' });
    const buffer = Buffer.from(res.data, 'base64');
    fs.writeFileSync(outputPath, buffer);
    console.log(`[screenshot] Saved (${buffer.length} bytes): ${outputPath}`);

    if (fs.existsSync(artifactDir)) {
      const artPath = path.join(artifactDir, path.basename(outputPath));
      fs.writeFileSync(artPath, buffer);
    }
  }

  close() {
    try {
      this.ws.close();
    } catch {}
  }
}

async function waitForServer(url: string, timeoutMs = 25000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 600));
  }
  throw new Error(`Server at ${url} did not become ready within ${timeoutMs}ms`);
}

async function run() {
  console.log('--- Starting Smoke Pass Setup ---');

  // 1. Spawn backend apps/pwa on port 3005
  console.log(`Starting apps/pwa on port ${PWA_PORT}...`);
  const pwaProc = spawn(
    'npx',
    ['next', 'start', '-p', String(PWA_PORT)],
    {
      cwd: path.resolve(process.cwd(), 'apps/pwa'),
      env: {
        ...process.env,
        PORT: String(PWA_PORT),
        SMS_DEV_MODE: 'true',
        SMS_OUTBOX_PATH: path.resolve(process.cwd(), 'storage/sms-outbox.json'),
      },
      shell: true,
      stdio: 'pipe',
    }
  );

  // 2. Spawn frontend apps/pwacreat-web on port 5173
  console.log(`Starting apps/pwacreat-web on port ${FRONTEND_PORT}...`);
  const webProc = spawn(
    'npx',
    ['vite', '--port', String(FRONTEND_PORT)],
    {
      cwd: path.resolve(process.cwd(), 'apps/pwacreat-web'),
      env: {
        ...process.env,
        VITE_API_BASE_URL: `http://localhost:${PWA_PORT}`,
      },
      shell: true,
      stdio: 'pipe',
    }
  );

  let chromeProc: ChildProcess | null = null;
  let pageClient: CdpClient | null = null;

  try {
    await waitForServer(`http://127.0.0.1:${PWA_PORT}/api/auth/session`);
    console.log(`apps/pwa is ready on http://127.0.0.1:${PWA_PORT}`);

    await waitForServer(`http://127.0.0.1:${FRONTEND_PORT}`);
    console.log(`apps/pwacreat-web is ready on http://127.0.0.1:${FRONTEND_PORT}`);

    // 3. Launch headless Chrome with clean profile
    console.log('Launching headless Chrome...');
    const chromeProfile = path.resolve(process.cwd(), 'storage/temp-chrome-profile');
    if (fs.existsSync(chromeProfile)) {
      try { fs.rmSync(chromeProfile, { recursive: true, force: true }); } catch {}
    }
    fs.mkdirSync(chromeProfile, { recursive: true });

    chromeProc = spawn(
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

    await waitForServer(`http://127.0.0.1:${CHROME_DEBUG_PORT}/json/version`, 15000);

    // 4. Create target page
    const newPageRes = await fetch(`http://127.0.0.1:${CHROME_DEBUG_PORT}/json/new?http://127.0.0.1:${FRONTEND_PORT}`, {
      method: 'PUT',
    });
    const pageTarget = await newPageRes.json();
    console.log('Connecting CDP to page target:', pageTarget.webSocketDebuggerUrl);

    pageClient = await CdpClient.connect(pageTarget.webSocketDebuggerUrl);
    await pageClient.send('Page.enable');
    await pageClient.send('Runtime.enable');
    await pageClient.send('DOM.enable');
    await pageClient.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });

    // Wait until StartScreen input is rendered
    console.log('Waiting for StartScreen to mount...');
    await pageClient.waitForFunction(`Boolean(document.getElementById('instagram-handle'))`);
    await new Promise((r) => setTimeout(r, 1000));

    // SCREENSHOT 1: Start Screen
    console.log('Capturing Screenshot 1: Start Screen...');
    await pageClient.captureScreenshot(path.join(screenshotsDir, '01-start-screen.png'));

    // Enter handle 'appwebino'
    console.log('Entering handle "appwebino"...');
    await pageClient.eval(`
      (() => {
        const input = document.getElementById('instagram-handle');
        if (input) {
          const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
          setter.call(input, 'appwebino');
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
        }
      })()
    `);
    await new Promise((r) => setTimeout(r, 500));

    // Click submit to start building
    console.log('Clicking Start Building button...');
    await pageClient.eval(`
      (() => {
        const form = document.querySelector('form');
        if (form) form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      })()
    `);

    // Wait for BuildingScreen active state
    console.log('Waiting for BuildingScreen...');
    await pageClient.waitForFunction(`Boolean(document.querySelector('.animate-pulse') || document.body.innerText.includes('در حال آماده‌سازی'))`);
    await new Promise((r) => setTimeout(r, 1000));

    // SCREENSHOT 2: Building Screen
    console.log('Capturing Screenshot 2: Building Screen...');
    await pageClient.captureScreenshot(path.join(screenshotsDir, '02-building-screen.png'));

    // Wait for "مشاهده پیش‌نمایش زنده" button to appear when building is done
    console.log('Waiting for building to finish and "مشاهده پیش‌نمایش زنده" button...');
    await pageClient.waitForFunction(`
      Array.from(document.querySelectorAll('button')).some(b => b.textContent && b.textContent.includes('مشاهده پیش‌نمایش زنده'))
    `, 20000);

    // Click "مشاهده پیش‌نمایش زنده"
    console.log('Clicking "مشاهده پیش‌نمایش زنده"...');
    await pageClient.eval(`
      (() => {
        const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('مشاهده پیش‌نمایش زنده'));
        if (btn) btn.click();
      })()
    `);

    // Wait for LivePreviewScreen to render
    console.log('Waiting for LivePreviewScreen...');
    await pageClient.waitForFunction(`
      Array.from(document.querySelectorAll('button, span, h1, h2')).some(el => el.textContent && (el.textContent.includes('ویرایش در استودیو') || el.textContent.includes('پیش‌نمایش')))
    `);
    await new Promise((r) => setTimeout(r, 1500));

    // SCREENSHOT 3: Live Preview Screen
    console.log('Capturing Screenshot 3: Live Preview Screen...');
    await pageClient.captureScreenshot(path.join(screenshotsDir, '03-live-preview.png'));

    // Navigate to My Sites
    console.log('Navigating to My Sites tab in Header...');
    await pageClient.eval(`
      (() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const sitesBtns = buttons.filter(b => b.textContent && b.textContent.includes('سایت‌های من'));
        for (const btn of sitesBtns) {
          try { btn.click(); } catch {}
        }
      })()
    `);

    // Wait for either login form or dashboard
    console.log('Waiting for My Sites view (login or dashboard)...');
    await pageClient.waitForFunction(`
      Boolean(document.getElementById('login-phone') || document.body.innerText.includes('داشبورد سایت‌های من'))
    `);
    await new Promise((r) => setTimeout(r, 800));

    const isLoginNeeded = await pageClient.eval(`Boolean(document.getElementById('login-phone'))`);

    if (isLoginNeeded) {
      // SCREENSHOT 4: Login Screen (My Sites Unauthenticated)
      console.log('Capturing Screenshot 4: Login Screen...');
      await pageClient.captureScreenshot(path.join(screenshotsDir, '04-login-screen.png'));

      // Enter Iranian phone number
      console.log(`Entering phone number "${TEST_PHONE}"...`);
      await pageClient.eval(`
        (() => {
          const phoneInput = document.getElementById('login-phone');
          if (phoneInput) {
            const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
            setter.call(phoneInput, '${TEST_PHONE}');
            phoneInput.dispatchEvent(new Event('input', { bubbles: true }));
            phoneInput.dispatchEvent(new Event('change', { bubbles: true }));
          }
          const submitBtn = document.querySelector('form button[type="submit"]');
          if (submitBtn) submitBtn.click();
        })()
      `);

      // Wait for OTP input to appear
      console.log('Waiting for OTP input to mount...');
      await pageClient.waitForFunction(`Boolean(document.getElementById('login-otp'))`);

      // Retrieve generated OTP from dev outbox
      const outboxPath = path.resolve(process.cwd(), 'storage/sms-outbox.json');
      const otpCode = getLatestOtpFromOutbox(outboxPath, TEST_PHONE);
      console.log(`Retrieved OTP code from dev outbox: ${otpCode}`);

      if (!otpCode) {
        throw new Error(`Failed to find OTP code for ${TEST_PHONE} in outbox: ${outboxPath}`);
      }

      // Enter OTP Code
      console.log('Entering OTP code into login form...');
      await pageClient.eval(`
        (() => {
          const otpInput = document.getElementById('login-otp');
          if (otpInput) {
            const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
            setter.call(otpInput, '${otpCode}');
            otpInput.dispatchEvent(new Event('input', { bubbles: true }));
            otpInput.dispatchEvent(new Event('change', { bubbles: true }));
          }
          const verifyBtn = document.querySelector('form button[type="submit"]');
          if (verifyBtn) verifyBtn.click();
        })()
      `);

      // Wait for authenticated My Sites dashboard
      console.log('Waiting for My Sites dashboard to mount...');
      await pageClient.waitForFunction(`
        document.body.innerText.includes('داشبورد سایت‌های من')
      `);
      await new Promise((r) => setTimeout(r, 1500));
    } else {
      console.log('Already authenticated, displaying My Sites dashboard...');
      await pageClient.captureScreenshot(path.join(screenshotsDir, '04-login-screen.png'));
    }

    // Ensure @appwebino is linked to this user's dashboard (via Claim Site)
    console.log('Ensuring @appwebino is visible in My Sites (claim if needed)...');
    await pageClient.eval(`
      (() => {
        const claimBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('ثبت مالکیت پیج'));
        if (claimBtn) {
          claimBtn.click();
        }
      })()
    `);
    await new Promise((r) => setTimeout(r, 600));

    await pageClient.eval(`
      (() => {
        const input = document.querySelector('input[placeholder*="appwebino"]');
        if (input) {
          const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
          setter.call(input, 'appwebino');
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
        }
        const submitClaim = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('ثبت و تایید'));
        if (submitClaim) submitClaim.click();
      })()
    `);
    await new Promise((r) => setTimeout(r, 2000));

    // SCREENSHOT 5: My Sites Dashboard (with real @appwebino)
    console.log('Capturing Screenshot 5: My Sites Dashboard...');
    await pageClient.captureScreenshot(path.join(screenshotsDir, '05-my-sites-dashboard.png'));

    console.log('--- Smoke Pass Completed Successfully! ---');
  } finally {
    if (pageClient) pageClient.close();
    if (chromeProc) {
      chromeProc.kill();
    }
    if (webProc) {
      webProc.kill();
    }
    if (pwaProc) {
      pwaProc.kill();
    }
  }
}

run().catch((err) => {
  console.error('Smoke Pass Failed:', err);
  process.exit(1);
});
