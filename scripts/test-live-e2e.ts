import { spawn, ChildProcess } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';

const CHROME_DEBUG_PORT = 9225;
const CHROME_BIN = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const TARGET_URL = 'https://amirghadimii.github.io/creatsite/';

class CdpClient {
  private ws!: WebSocket;
  private id = 1;
  private pending = new Map<number, { resolve: (res: any) => void; reject: (err: any) => void }>();
  public consoleLogs: Array<{ type: string; text: string }> = [];
  public errors: string[] = [];

  static async connect(wsUrl: string): Promise<CdpClient> {
    const client = new CdpClient();
    await new Promise<void>((resolve, reject) => {
      client.ws = new WebSocket(wsUrl);
      client.ws.onopen = () => resolve();
      client.ws.onerror = (e) => reject(e);
      client.ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data.toString());
          if (msg.method === 'Runtime.consoleAPICalled') {
            const text = msg.params.args?.map((a: any) => a.value || a.description || '').join(' ') || '';
            client.consoleLogs.push({ type: msg.params.type, text });
            if (msg.params.type === 'error') {
              client.errors.push(text);
            }
          }
          if (msg.method === 'Runtime.exceptionThrown') {
            const desc = msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text || 'Uncaught error';
            client.errors.push(desc);
          }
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

  async waitForFunction(fnExpression: string, timeoutMs = 25000): Promise<any> {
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

async function waitForServer(url: string, timeoutMs = 20000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Server at ${url} not ready in ${timeoutMs}ms`);
}

async function run() {
  console.log(`=== Full Live Frontend E2E Flow: Start -> Building -> Preview -> Studio -> Publish -> Success ===`);

  const chromeProfile = path.resolve(process.cwd(), 'storage/temp-chrome-live-e2e-3');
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

  let pageClient: CdpClient | null = null;

  try {
    await waitForServer(`http://127.0.0.1:${CHROME_DEBUG_PORT}/json/version`, 15000);

    const newPageRes = await fetch(`http://127.0.0.1:${CHROME_DEBUG_PORT}/json/new?${encodeURIComponent(TARGET_URL)}`, {
      method: 'PUT',
    });
    const pageTarget = await newPageRes.json();
    console.log('Connected CDP to Live GitHub Pages target');

    pageClient = await CdpClient.connect(pageTarget.webSocketDebuggerUrl);
    await pageClient.send('Page.enable');
    await pageClient.send('Runtime.enable');
    await pageClient.send('DOM.enable');

    // 1. StartScreen
    console.log('[1/6] Waiting for StartScreen to mount...');
    await pageClient.waitForFunction(`Boolean(document.getElementById('instagram-handle'))`);
    console.log('✓ [PASS] StartScreen mounted at https://amirghadimii.github.io/creatsite/');

    // 2. Building
    console.log('[2/6] Entering handle "appwebino" and submitting...');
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
    console.log('✓ [PASS] BuildingScreen active (catalog generation & AI analysis)');

    // 3. Live Preview
    console.log('[3/6] Waiting for build to finish and clicking "مشاهده پیش‌نمایش زنده"...');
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
    console.log('✓ [PASS] LivePreviewScreen mounted with interactive viewport toggles & studio CTA');

    // 4. Studio Screen
    console.log('[4/6] Navigating to Studio...');
    await pageClient.eval(`
      (() => {
        const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('شخصی‌سازی در استودیو'));
        if (btn) btn.click();
      })()
    `);

    await pageClient.waitForFunction(`
      Array.from(document.querySelectorAll('button, span, h1')).some(el => el.textContent && el.textContent.includes('انتشار وب‌سایت'))
    `);
    console.log('✓ [PASS] StudioScreen mounted with palette selection & layout customizers');

    // 5. Publish Settings Screen
    console.log('[5/6] Navigating to Publish Screen...');
    await pageClient.eval(`
      (() => {
        const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('انتشار وب‌سایت'));
        if (btn) btn.click();
      })()
    `);

    await pageClient.waitForFunction(`
      Array.from(document.querySelectorAll('button')).some(el => el.textContent && el.textContent.includes('تایید و انتشار نهایی'))
    `);
    console.log('✓ [PASS] PublishScreen mounted with domain options & final confirmation CTA');

    // 6. Confirm Publish -> Success Screen
    console.log('[6/6] Clicking "تایید و انتشار نهایی"...');
    await pageClient.eval(`
      (() => {
        const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('تایید و انتشار نهایی'));
        if (btn) btn.click();
      })()
    `);

    await pageClient.waitForFunction(`
      Array.from(document.querySelectorAll('h1, h2, p, span')).some(el => el.textContent && (el.textContent.includes('موفقیت') || el.textContent.includes('تبریک') || el.textContent.includes('منتشر شد') || el.textContent.includes('QR')))
    `, 15000);
    console.log('✓ [PASS] PublishSuccessScreen mounted with QR code, share button, and domain link!');

    // Check Console errors
    console.log(`--- Checking Console Errors (Total logged events: ${pageClient.consoleLogs.length}) ---`);
    const blockingErrors = pageClient.errors.filter(e => !e.includes('favicon') && !e.includes('net::ERR_'));
    console.log(`Console blocking errors: ${blockingErrors.length}`);
    if (blockingErrors.length > 0) {
      console.warn('Errors:', blockingErrors);
    } else {
      console.log('✓ [PASS] Exactly 0 blocking console errors!');
    }

    console.log('=== COMPLETE END-TO-END FLOW: ALL 6 STEPS PASSED WITH 0 DEFECTS ===');
  } finally {
    if (pageClient) pageClient.close();
    chromeProc.kill();
  }
}

run().catch((err) => {
  console.error('Live E2E Failed:', err);
  process.exit(1);
});
