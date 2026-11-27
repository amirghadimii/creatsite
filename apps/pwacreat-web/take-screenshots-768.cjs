const path = require('path');
const fs = require('fs');
const { chromium } = require(path.resolve(__dirname, '../../node_modules/.pnpm/playwright@1.65.1/node_modules/playwright'));

async function run() {
  const artifactDir = 'C:\\Users\\Ghadimi\\.gemini\\antigravity\\brain\\12fa92ed-8d01-472f-b7c4-ad2d74331c78';
  
  const browser = await chromium.launch({
    headless: true,
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
  });

  const ctx768 = await browser.newContext({
    viewport: { width: 768, height: 1024 },
    isMobile: false,
    deviceScaleFactor: 2
  });
  const page = await ctx768.newPage();
  const errors = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('pageerror', err => errors.push(err.message));

  // 1. Screen 1: Start Screen (768px)
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  const shot1 = path.join(artifactDir, 'start-768.png');
  await page.screenshot({ path: shot1, fullPage: false });
  console.log(`Saved: ${shot1}`);

  // 2. Screen 2: Building Screen (768px)
  await page.click('button:has-text("@cafe_nemooneh")');
  await page.waitForTimeout(100);
  await page.click('button[type="submit"]');
  await page.waitForTimeout(1000); // in progress
  const shot2 = path.join(artifactDir, 'building-768.png');
  await page.screenshot({ path: shot2, fullPage: false });
  console.log(`Saved: ${shot2}`);

  // Wait for 100%
  await page.waitForSelector('button:has-text("مشاهده پیش‌نمایش زنده")', { timeout: 10000 });
  await page.click('button:has-text("مشاهده پیش‌نمایش زنده")');
  await page.waitForTimeout(500);

  // 3. Screen 3: Live Preview Screen (768px)
  const shot3 = path.join(artifactDir, 'preview-768.png');
  await page.screenshot({ path: shot3, fullPage: false });
  console.log(`Saved: ${shot3}`);

  // 4. Screen 4: Studio Screen (768px)
  await page.locator('button:has-text("شخصی‌سازی در استودیو"):visible').first().click();
  await page.waitForTimeout(600);
  const shot4 = path.join(artifactDir, 'studio-768.png');
  await page.screenshot({ path: shot4, fullPage: false });
  console.log(`Saved: ${shot4}`);

  // 5. Screen 5: Publish Screen (768px)
  await page.locator('button:has-text("مرحله بعد: انتشار وب‌سایت"):visible').first().click();
  await page.waitForTimeout(500);
  const shot5 = path.join(artifactDir, 'publish-768.png');
  await page.screenshot({ path: shot5, fullPage: false });
  console.log(`Saved: ${shot5}`);

  // 6. Screen 7: Publish Success Screen (768px)
  await page.locator('button:has-text("تایید و انتشار نهایی"):visible').first().click();
  await page.waitForTimeout(800);
  const shot7 = path.join(artifactDir, 'success-768.png');
  await page.screenshot({ path: shot7, fullPage: false });
  console.log(`Saved: ${shot7}`);

  // 7. Screen 6: My Sites Populated (768px)
  await page.locator('button:has-text("مشاهده در سایت‌های من"):visible').first().click();
  await page.waitForTimeout(600);
  const shot6Pop = path.join(artifactDir, 'mysites-768.png');
  await page.screenshot({ path: shot6Pop, fullPage: false });
  console.log(`Saved: ${shot6Pop}`);

  // 8. Screen 6: My Sites Empty State (768px)
  await page.click('button:has-text("مشاهده حالت خالی")');
  await page.waitForTimeout(400);
  const shot6Empty = path.join(artifactDir, 'mysites-empty-768.png');
  await page.screenshot({ path: shot6Empty, fullPage: false });
  console.log(`Saved: ${shot6Empty}`);

  if (errors.length > 0) {
    console.log('Errors at 768px:', errors);
  } else {
    console.log('Console clean at 768px (0 errors)');
  }

  await ctx768.close();
  await browser.close();
  console.log('ALL 768PX SCREENSHOTS CAPTURED SUCCESSFULLY');
}

run().catch(console.error);
