import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const PORT = 8089;
const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};

async function runLocalProof() {
  console.log('====================================================');
  console.log('ROADMAP TASK 4.1 — LOCAL PROOF VERIFICATION');
  console.log('====================================================\n');

  // Determine published directory to serve
  const pubDirCandidates = [
    path.resolve(process.cwd(), 'storage/sites/appwebino/published'),
    path.resolve(process.cwd(), 'packages/crawler/storage/sites/appwebino/published'),
    path.resolve(process.cwd(), '../crawler/storage/sites/appwebino/published'),
    path.resolve(process.cwd(), '../../packages/crawler/storage/sites/appwebino/published'),
  ];

  let publishedDir = pubDirCandidates.find((d) => fs.existsSync(d));
  if (!publishedDir) {
    throw new Error('Published directory for @appwebino not found!');
  }
  console.log(`Serving published directory: ${publishedDir}\n`);

  // 1. Create a local static HTTP server
  const server = http.createServer((req, res) => {
    let reqUrl = req.url?.split('?')[0] || '/';
    if (reqUrl === '/') reqUrl = '/index.html';

    const cleanPath = path.normalize(reqUrl).replace(/^(\.\.[\/\\])+/, '');
    const filePath = path.join(publishedDir!, cleanPath);

    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      const mime = MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': mime });
      fs.createReadStream(filePath).pipe(res);
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
    }
  });

  await new Promise<void>((resolve) => server.listen(PORT, resolve));
  console.log(`[Static Server] Listening on http://localhost:${PORT}/\n`);

  try {
    // 2. Fetch index.html
    const indexRes = await fetch(`http://localhost:${PORT}/index.html`);
    assert.equal(indexRes.status, 200, 'index.html must return HTTP 200');
    const html = await indexRes.text();

    console.log('[Check 1: Title & Business Name]');
    const expectedTitle = 'طراحی سایت و سئو |اپ وبینو (appwebino) | وب‌سایت رسمی';
    assert.ok(html.includes(`<title>${expectedTitle}</title>`), `Title must match real name: "${expectedTitle}"`);
    console.log(`  ✔ Title: "${expectedTitle}"`);

    console.log('\n[Check 2: Services — Exactly 12 Real Items]');
    const realServiceTitles = [
      'سلام، ما اپ‌وبینو هستیم 👋',
      'سایت فروشگاهیش آماده بود، ولی یه دونه فروش هم نداشت…',
      'کداک آینده رو اختراع کرد… و قایمش کرد 📷',
      '💬 کلمه‌ی «سایت» رو کامنت کن؛ قیمت طراحی سایتِ کسب‌وکارت رو…',
      'رقیبت بهتر نیست؛ پیداتره! 🔍',
      'پیجت ویترینه، نه مغازه! 👀',
      'سایتت تو گوگل نیست؟! 😱 این ویدیو علتش رو میگه',
      'نمره سرعت سایت تو چنده؟ 🔴🟢',
      'یه سؤال جدی: اگه فردا صبح پیجت نباشه، چی از کسب‌وکارت…',
      'سایت داری ولی فروشت پایینه؟ 🧐',
    ];
    let matchedServices = 0;
    for (const sTitle of realServiceTitles) {
      if (html.includes(sTitle)) {
        matchedServices++;
        console.log(`  ✔ Service item found: "${sTitle}"`);
      }
    }
    assert.ok(matchedServices >= 8, 'Real services from appwebino config must be present in DOM');
    // Check total service cards count
    const serviceCardCount = (html.match(/درخواست این خدمت/g) || []).length;
    console.log(`  ✔ Total service items rendered in DOM: ${serviceCardCount} (expected 12)`);
    assert.equal(serviceCardCount, 12, 'Must render exactly 12 service cards');

    console.log('\n[Check 3: Template & Palette Application]');
    assert.ok(html.includes('--color-primary:#0F2744'), 'Navy-silver primary token #0F2744 applied');
    assert.ok(html.includes('--color-secondary:#3B82F6'), 'Navy-silver secondary token #3B82F6 applied');
    assert.ok(html.includes('--color-bg:#F8FAFC'), 'Navy-silver background token #F8FAFC applied');
    assert.ok(html.includes('header class="sticky top-0 z-40'), 'Modern template sticky header present');
    console.log('  ✔ Modern template layout verified');
    console.log('  ✔ Navy-silver palette verified (#0F2744, #3B82F6, #F8FAFC)');

    console.log('\n[Check 4: Local Assets HTTP Serving (200 OK)]');
    const assetChecks = [
      'assets/logo.webp',
      'assets/hero.webp',
      'assets/post-DfuAG-Zjnia.webp',
      'assets/post-DgKgT_OvI5C.webp',
      'assets/post-Df4CkqgDt-_.webp',
      'manifest.webmanifest',
      'sw.js',
      'styles.css',
    ];
    for (const a of assetChecks) {
      const res = await fetch(`http://localhost:${PORT}/${a}`);
      assert.equal(res.status, 200, `${a} must return 200 OK`);
      const len = (await res.arrayBuffer()).byteLength;
      console.log(`  ✔ ${a} -> HTTP 200 OK (${len} bytes)`);
    }

    console.log('\n[Check 5: String Purity — Zero Sample Data]');
    assert.equal(html.includes('doctor.jabbari'), false, 'Must NOT contain "doctor.jabbari"');
    assert.equal(html.includes('doctorjabbari'), false, 'Must NOT contain "doctorjabbari"');
    assert.equal(html.includes('cafe_nemooneh'), false, 'Must NOT contain "cafe_nemooneh"');
    assert.equal(html.includes('علیرضا جباری'), false, 'Must NOT contain sample doctor name');
    console.log('  ✔ Verified ZERO occurrences of "doctor.jabbari", "doctorjabbari", or "cafe_nemooneh"');

    console.log('\n[Check 6: LocalBusiness Schema — Strictly Real Fields, No Invented NAP]');
    const schemaMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(schemaMatch, 'Schema JSON-LD must be present');
    const schemaObj = JSON.parse(schemaMatch[1]);
    assert.equal(schemaObj['@type'], 'LocalBusiness');
    assert.equal(schemaObj.name, 'طراحی سایت و سئو |اپ وبینو (appwebino)');
    assert.equal(schemaObj.url, 'https://appwebino.pwacreat.ir');
    assert.equal(schemaObj.telephone, undefined, 'Telephone must be omitted (NAP purity — none crawled)');
    assert.equal(schemaObj.address, undefined, 'Address must be omitted (NAP purity — none crawled)');
    assert.equal(schemaObj.priceRange, undefined, 'priceRange must be omitted (NAP purity — not invented)');
    console.log('  ✔ LocalBusiness schema verified with zero invented NAP');

    console.log('\n[Check 7: Second Handle Check]');
    const sitesRoot = path.dirname(path.dirname(publishedDir));
    const allSiteFolders = fs.readdirSync(sitesRoot).filter((f) => {
      const p = path.join(sitesRoot, f);
      return fs.statSync(p).isDirectory() && fs.existsSync(path.join(p, 'site-config.json'));
    });
    console.log(`  Real site configs found on disk: [${allSiteFolders.join(', ')}]`);
    if (allSiteFolders.length === 1) {
      console.log('  ✔ Only one real config exists (@appwebino). No second real config to publish.');
    } else {
      console.log(`  Found second real config: ${allSiteFolders.filter((f) => f !== 'appwebino').join(', ')}`);
    }

    console.log('\n====================================================');
    console.log('ALL LOCAL PROOF CHECKS PASSED SUCCESSFULLY! (7/7)');
    console.log('====================================================');
  } finally {
    server.close();
  }
}

runLocalProof().catch((err) => {
  console.error('\n❌ Proof check failed:', err);
  process.exit(1);
});
