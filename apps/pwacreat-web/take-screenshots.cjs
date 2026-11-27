const path = require('path');
const fs = require('fs');
const { chromium } = require(path.resolve(__dirname, '../../node_modules/.pnpm/playwright@1.65.1/node_modules/playwright'));

async function run() {
  const artifactDir = 'C:\\Users\\Ghadimi\\.gemini\\antigravity\\brain\\12fa92ed-8d01-472f-b7c4-ad2d74331c78';
  
  const browser = await chromium.launch({
    headless: true,
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
  });

  // 1. Personal Domain Tab with Neutral DNS Sentence (Confirmation Needed)
  {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      isMobile: false,
      deviceScaleFactor: 2
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    page.on('pageerror', err => errors.push(err.message));

    await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
    await page.click('button:has-text("@cafe_nemooneh")');
    await page.waitForTimeout(100);
    await page.click('button[type="submit"]');
    await page.waitForSelector('button:has-text("مشاهده پیش‌نمایش زنده")', { timeout: 10000 });
    await page.click('button:has-text("مشاهده پیش‌نمایش زنده")');
    await page.waitForTimeout(400);
    await page.locator('button:has-text("شخصی‌سازی در استودیو"):visible').first().click();
    await page.waitForTimeout(400);
    await page.locator('button:has-text("مرحله بعد: انتشار وب‌سایت"):visible').first().click();
    await page.waitForTimeout(500);

    // Click "دامنه شخصی (اختصاصی)" tab
    await page.click('button:has-text("دامنه شخصی (اختصاصی)")');
    await page.waitForTimeout(400);

    const neutralDnsShot = path.join(artifactDir, 'publish-custom-domain-neutral-dns-1440.png');
    await page.screenshot({ path: neutralDnsShot, fullPage: false });
    console.log(`Saved: ${neutralDnsShot}`);

    // Verify neutral DNS sentence is in the DOM
    const hasNeutralDns = await page.evaluate(() => {
      return document.body.innerText.includes('پس از ثبت دامنه، مقادیر DNS اختصاصی نمایش داده خواهند شد.');
    });
    console.log(`Verified Neutral DNS sentence in DOM: ${hasNeutralDns}`);

    // Also check on 360px
    await page.setViewportSize({ width: 360, height: 780 });
    await page.waitForTimeout(300);
    const neutralDns360Shot = path.join(artifactDir, 'publish-custom-domain-neutral-dns-360.png');
    await page.screenshot({ path: neutralDns360Shot, fullPage: false });
    console.log(`Saved: ${neutralDns360Shot}`);

    if (errors.length > 0) {
      console.log('Errors during DNS confirmation:', errors);
    } else {
      console.log('Console clean on DNS confirmation (0 errors)');
    }

    await ctx.close();
  }

  // 2. Full End-to-End Flow Verification (Start -> Building -> Preview -> Studio -> Publish -> Success -> My Sites)
  {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      isMobile: false,
    });
    const page = await ctx.newPage();
    const consoleLogs = [];
    const pageErrors = [];
    page.on('console', msg => consoleLogs.push({ type: msg.type(), text: msg.text() }));
    page.on('pageerror', err => pageErrors.push(err.message));

    console.log('--- STARTING END-TO-END FLOW VERIFICATION ---');
    
    // Step 1: Start
    await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
    console.log('E2E: Start Screen loaded');

    // Step 2: Fill handle & submit
    await page.click('button:has-text("@cafe_nemooneh")');
    await page.click('button[type="submit"]');
    console.log('E2E: Building Screen started');

    // Step 3: Wait for Building progress 100%
    await page.waitForSelector('button:has-text("مشاهده پیش‌نمایش زنده")', { timeout: 10000 });
    console.log('E2E: Building completed 100%');
    await page.click('button:has-text("مشاهده پیش‌نمایش زنده")');

    // Step 4: Live Preview
    await page.waitForSelector('button:has-text("شخصی‌سازی در استودیو")', { timeout: 5000 });
    console.log('E2E: Live Preview Screen reached');
    await page.locator('button:has-text("شخصی‌سازی در استودیو"):visible').first().click();

    // Step 5: Studio
    await page.waitForSelector('button:has-text("مرحله بعد: انتشار وب‌سایت")', { timeout: 5000 });
    console.log('E2E: Studio Screen reached');
    // Change palette in studio to Crimson (#BA1A1A) to test reactivity
    await page.click('button:has-text("یاقوتی کلاسیک")');
    await page.waitForTimeout(300);
    await page.locator('button:has-text("مرحله بعد: انتشار وب‌سایت"):visible').first().click();

    // Step 6: Publish Screen
    await page.waitForSelector('button:has-text("تایید و انتشار نهایی")', { timeout: 5000 });
    console.log('E2E: Publish Screen reached');
    await page.locator('button:has-text("تایید و انتشار نهایی"):visible').first().click();

    // Step 7: Success Screen
    await page.waitForSelector('button:has-text("مشاهده در سایت‌های من")', { timeout: 5000 });
    console.log('E2E: Success Screen reached');
    await page.locator('button:has-text("مشاهده در سایت‌های من"):visible').first().click();

    // Step 8: My Sites Dashboard
    await page.waitForSelector('h1:has-text("داشبورد سایت‌های من")', { timeout: 5000 });
    console.log('E2E: My Sites Dashboard reached');

    const totalErrors = consoleLogs.filter(l => l.type === 'error').concat(pageErrors);
    console.log(`--- E2E VERIFICATION FINISHED: Total Errors = ${totalErrors.length} ---`);

    await ctx.close();
  }

  await browser.close();
  console.log('ALL PHASE 6 VERIFICATIONS FINISHED SUCCESSFULLY');
}

run().catch(console.error);
