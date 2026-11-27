/**
 * ==============================================================================
 * INSTASITE (اینستاسایت) — PRODUCTION-MODE LOCAL PROOF
 * ==============================================================================
 * Roadmap Task 6.1 — Requirement 2
 *
 * Verifies:
 * 1. Environment in NODE_ENV=production mode.
 * 2. Adapter refusal 1: SMS dev outbox is OFF in production; unconfigured fails loudly.
 * 3. Adapter refusal 2: PAYMENT_GATEWAY=test is strictly REFUSED in production.
 * 4. Production builds of apps/pwa, apps/renderer, and apps/pwacreat-web are verified.
 * 5. Production Next.js servers boot cleanly:
 *    - PWA API session endpoint responds (HTTP 200, { authenticated: false })
 *    - Renderer serves published @appwebino site (HTTP 200, real content, zero sample strings)
 *    - Frontend SPA serves valid production HTML bundle.
 * ==============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn, ChildProcess } from 'node:child_process';
import assert from 'node:assert/strict';

// Set production environment before loading modules
process.env.NODE_ENV = 'production';
process.env.SMS_DEV_MODE = 'false';
delete process.env.SMS_PROVIDER;
delete process.env.SMS_OUTBOX_PATH;

import {
  getSmsSender,
  ProductionSmsSender,
  getPaymentGateway,
  UnconfiguredPaymentGateway,
  getRawSqlite,
  resolveSqlitePath,
} from '../packages/shared/dist/index.js';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const PWA_DIR = path.join(ROOT_DIR, 'apps/pwa');
const RENDERER_DIR = path.join(ROOT_DIR, 'apps/renderer');
const WEB_DIR = path.join(ROOT_DIR, 'apps/pwacreat-web');

interface ProofResult {
  step: string;
  status: 'PASS' | 'FAIL';
  details: string;
  outputSnippet?: string;
}

const results: ProofResult[] = [];

function recordResult(step: string, status: 'PASS' | 'FAIL', details: string, outputSnippet?: string) {
  results.push({ step, status, details, outputSnippet });
  const icon = status === 'PASS' ? '✓' : '✖';
  console.log(`${icon} [${step}]: ${details}`);
  if (outputSnippet) {
    console.log(`   Captured Output:\n   ${outputSnippet.split('\n').join('\n   ')}`);
  }
}

async function verifyAdapterRefusals() {
  console.log('\n--- 1. Adapter Refusal Verifications (NODE_ENV=production) ---');

  // Refusal 1: SMS Dev Outbox OFF & unconfigured loud failure
  try {
    process.env.NODE_ENV = 'production';
    process.env.SMS_DEV_MODE = 'false';
    delete process.env.SMS_PROVIDER;

    const smsSender = getSmsSender();
    assert.ok(
      smsSender instanceof ProductionSmsSender,
      'SMS sender in production must be instance of ProductionSmsSender'
    );

    let smsErrorMsg = '';
    try {
      await smsSender.sendOtp('09123456789', '123456');
    } catch (err: any) {
      smsErrorMsg = err?.message || String(err);
    }

    assert.equal(
      smsErrorMsg,
      'SMS provider not configured',
      'Production SMS sender must fail loudly when provider is unconfigured'
    );

    // Verify outbox file was NOT written or touched
    const outboxPath = path.join(ROOT_DIR, 'storage/sms-outbox.json');
    const outboxExists = fs.existsSync(outboxPath);
    let outboxCheck = 'Outbox file does not exist.';
    if (outboxExists) {
      const content = fs.readFileSync(outboxPath, 'utf8');
      assert.ok(
        !content.includes('123456'),
        'SMS dev outbox must NOT contain the OTP code in production mode'
      );
      outboxCheck = 'Outbox file exists from dev/test but does not contain the production OTP code.';
    }

    recordResult(
      'SMS Adapter Refusal',
      'PASS',
      'Dev outbox strictly OFF. ProductionSmsSender active and failed loudly with "SMS provider not configured".',
      `Sender: ProductionSmsSender\nError thrown: "${smsErrorMsg}"\nOutbox verification: ${outboxCheck}`
    );
  } catch (err: any) {
    recordResult('SMS Adapter Refusal', 'FAIL', err.message);
  }

  // Refusal 2: PAYMENT_GATEWAY=test strictly refused in production
  try {
    process.env.NODE_ENV = 'production';
    process.env.PAYMENT_GATEWAY = 'test';

    let paymentErrorMsg = '';
    try {
      getPaymentGateway();
    } catch (err: any) {
      paymentErrorMsg = err?.message || String(err);
    }

    assert.ok(
      paymentErrorMsg.includes('Test payment gateway cannot be used in production'),
      `Expected production test gateway refusal, got: "${paymentErrorMsg}"`
    );

    // Also verify unset payment gateway
    delete process.env.PAYMENT_GATEWAY;
    const unconfiguredGateway = getPaymentGateway();
    assert.ok(
      unconfiguredGateway instanceof UnconfiguredPaymentGateway,
      'Unset gateway must return UnconfiguredPaymentGateway'
    );

    recordResult(
      'Payment Gateway Refusal',
      'PASS',
      'PAYMENT_GATEWAY=test is strictly REFUSED under NODE_ENV=production. Unset gateway fails loudly.',
      `Error thrown on test gateway: "${paymentErrorMsg}"\nUnset gateway type: UnconfiguredPaymentGateway`
    );
  } catch (err: any) {
    recordResult('Payment Gateway Refusal', 'FAIL', err.message);
  }
}

async function verifyBuildArtifacts() {
  console.log('\n--- 2. Production Build Artifacts Verification ---');

  // Apps/PWA
  const pwaBuildId = path.join(PWA_DIR, '.next/BUILD_ID');
  assert.ok(fs.existsSync(pwaBuildId), 'apps/pwa production build (.next/BUILD_ID) must exist');
  const pwaId = fs.readFileSync(pwaBuildId, 'utf8').trim();

  // Apps/Renderer
  const rendererBuildId = path.join(RENDERER_DIR, '.next/BUILD_ID');
  assert.ok(fs.existsSync(rendererBuildId), 'apps/renderer production build (.next/BUILD_ID) must exist');
  const rendererId = fs.readFileSync(rendererBuildId, 'utf8').trim();

  // Apps/pwacreat-web
  const webDist = path.join(WEB_DIR, 'dist/index.html');
  assert.ok(fs.existsSync(webDist), 'apps/pwacreat-web production build (dist/index.html) must exist');
  const webHtml = fs.readFileSync(webDist, 'utf8');
  assert.ok(webHtml.includes('<div id="root">'), 'pwacreat-web dist/index.html must contain #root div');

  recordResult(
    'Production Builds Verification',
    'PASS',
    'All three applications possess valid, compiled production builds.',
    `apps/pwa BUILD_ID: ${pwaId}\napps/renderer BUILD_ID: ${rendererId}\napps/pwacreat-web dist/index.html: ${webHtml.length} bytes (contains <div id="root">)`
  );
}

function fetchHttp(url: string, headers: Record<string, string> = {}): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.get(url, { headers }, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        resolve({
          status: res.statusCode || 0,
          headers: res.headers,
          body: data,
        });
      });
    });
    req.on('error', reject);
    req.setTimeout(10000, () => {
      req.destroy(new Error('Request timed out'));
    });
  });
}

async function waitForPort(port: number, maxWaitMs = 15000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    try {
      await new Promise<void>((resolve, reject) => {
        const socket = http.get(`http://127.0.0.1:${port}/`, () => {
          resolve();
        });
        socket.on('error', reject);
        socket.setTimeout(1000, () => socket.destroy(new Error('timeout')));
      });
      return true;
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  return false;
}

async function verifyLiveServices() {
  console.log('\n--- 3. Live Production Server Verification & Health-Checks ---');

  const pnpmCmd = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
  const procs: ChildProcess[] = [];

  try {
    // 1. Boot apps/pwa in production mode (port 3000)
    console.log('Starting apps/pwa on port 3000 (next start)...');
    const pwaProc = spawn(pnpmCmd, ['--filter', '@instasite/pwa', 'start'], {
      cwd: ROOT_DIR,
      shell: true,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        PORT: '3000',
      },
      stdio: 'pipe',
    });
    procs.push(pwaProc);

    // 2. Boot apps/renderer in production mode (port 3001)
    console.log('Starting apps/renderer on port 3001 (next start)...');
    const rendererProc = spawn(pnpmCmd, ['--filter', '@instasite/renderer', 'start'], {
      cwd: ROOT_DIR,
      shell: true,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        PORT: '3001',
      },
      stdio: 'pipe',
    });
    procs.push(rendererProc);

    // 3. Simple static server for pwacreat-web dist (port 5173)
    const webDistDir = path.join(WEB_DIR, 'dist');
    const staticServer = http.createServer((req, res) => {
      const filePath = path.join(webDistDir, 'index.html');
      if (fs.existsSync(filePath)) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        fs.createReadStream(filePath).pipe(res);
      } else {
        res.writeHead(404);
        res.end('Not found');
      }
    });
    await new Promise<void>((resolve) => staticServer.listen(5173, resolve));
    console.log('Static server for pwacreat-web serving dist on port 5173...');

    // Wait for services to be ready
    console.log('Waiting for Next.js production servers to accept connections...');
    const pwaReady = await waitForPort(3000, 20000);
    const rendererReady = await waitForPort(3001, 20000);

    assert.ok(pwaReady, 'apps/pwa did not start listening on port 3000 within timeout');
    assert.ok(rendererReady, 'apps/renderer did not start listening on port 3001 within timeout');
    console.log('Both Next.js production servers are accepting HTTP connections.');

    // Health-check 1: PWA Auth Session Endpoint
    console.log('\nTesting PWA Auth Session Endpoint: GET http://127.0.0.1:3000/api/auth/session');
    const sessionRes = await fetchHttp('http://127.0.0.1:3000/api/auth/session');
    assert.equal(sessionRes.status, 200, `Expected HTTP 200, got ${sessionRes.status}`);
    const sessionJson = JSON.parse(sessionRes.body);
    assert.equal(sessionJson.authenticated, false);
    recordResult(
      'PWA Session API Health-Check',
      'PASS',
      'API session endpoint responded with HTTP 200 and unauthenticated session state.',
      `HTTP Status: ${sessionRes.status}\nResponse Body: ${sessionRes.body.trim()}`
    );

    // Health-check 2: Renderer Published Site for @appwebino
    console.log('\nTesting Renderer Site Endpoint: GET http://127.0.0.1:3001/?subdomain=appwebino');
    const siteRes = await fetchHttp('http://127.0.0.1:3001/?subdomain=appwebino', {
      Host: 'appwebino.pwacreat.ir',
    });
    assert.equal(siteRes.status, 200, `Expected HTTP 200, got ${siteRes.status}`);
    assert.ok(
      siteRes.body.includes('اپوبینو') || siteRes.body.includes('AppWebino'),
      'Renderer response must contain real business name "اپوبینو" or "AppWebino"'
    );
    assert.ok(
      !siteRes.body.includes('doctor.jabbari') && !siteRes.body.includes('cafe_nemooneh'),
      'Renderer response must NOT contain any forbidden sample strings'
    );
    assert.ok(
      siteRes.body.includes('application/ld+json'),
      'Renderer response must contain Schema.org LocalBusiness JSON-LD'
    );
    recordResult(
      'Renderer @appwebino Site Health-Check',
      'PASS',
      'Renderer dynamically rendered @appwebino with HTTP 200, real title/content, and Schema.org metadata.',
      `HTTP Status: ${siteRes.status}\nContent-Length: ${siteRes.body.length} bytes\nTitle verified: Real @appwebino brand present\nSample data check: Clean (zero forbidden strings)`
    );

    // Health-check 3: Frontend SPA
    console.log('\nTesting Frontend SPA: GET http://127.0.0.1:5173/');
    const frontRes = await fetchHttp('http://127.0.0.1:5173/');
    assert.equal(frontRes.status, 200, `Expected HTTP 200, got ${frontRes.status}`);
    assert.ok(frontRes.body.includes('<div id="root">'), 'Frontend must serve root div for React');
    recordResult(
      'Frontend SPA Serving Health-Check',
      'PASS',
      'Frontend dist bundle served valid HTML on base domain.',
      `HTTP Status: ${frontRes.status}\nContent-Length: ${frontRes.body.length} bytes\nRoot element present: <div id="root">`
    );

    staticServer.close();
  } finally {
    console.log('\nShutting down temporary test processes...');
    for (const proc of procs) {
      if (proc && proc.pid) {
        try {
          if (process.platform === 'win32') {
            spawn('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { shell: true, stdio: 'ignore' });
          } else {
            proc.kill('SIGTERM');
          }
        } catch {
          // ignore
        }
      }
    }
    // Give them a moment to exit cleanly
    await new Promise((r) => setTimeout(r, 1500));
  }
}

async function main() {
  console.log('==================================================================');
  console.log('  INSTASITE — PRODUCTION-MODE LOCAL PROOF (TASK 6.1)');
  console.log('==================================================================');

  await verifyAdapterRefusals();
  await verifyBuildArtifacts();
  await verifyLiveServices();

  console.log('\n==================================================================');
  console.log('  PROOF EXECUTION SUMMARY');
  console.log('==================================================================');
  let allPassed = true;
  for (const r of results) {
    const icon = r.status === 'PASS' ? '✓' : '✖';
    console.log(`${icon} [${r.status}] ${r.step}: ${r.details}`);
    if (r.status === 'FAIL') allPassed = false;
  }

  if (allPassed) {
    console.log('\n✓ ALL PRODUCTION PROOFS PASSED SUCCESSFULLY.');
    process.exit(0);
  } else {
    console.error('\n✖ SOME PRODUCTION PROOFS FAILED.');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal proof error:', err);
  process.exit(1);
});
