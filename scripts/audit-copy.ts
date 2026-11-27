import fs from 'node:fs/promises';
import path from 'node:path';

const FORBIDDEN_WORDS = [
  'تضمینی',
  'تضمین‌می‌شود',
  '۱۰۰٪ تضمینی',
];

// Price patterns like: ۳۵۰,۰۰۰ تومان, 500,000 ریال, ۵ میلیون تومان
const PRICE_PATTERNS = [
  /\b\d{1,3}(?:[,\s،]\d{3})+\s*(?:تومان|ریال)\b/i,
  /[۰-۹]{1,3}(?:[,\s،][۰-۹]{3})+\s*(?:تومان|ریال)/,
  /[۰-۹]+\s*میلیون\s*تومان/,
];

async function scanDirectory(dir: string, violations: string[]) {
  const entries = await fs.readdir(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      if (['node_modules', '.next', '.git', 'dist'].includes(entry.name)) {
        continue;
      }
      await scanDirectory(fullPath, violations);
    } else if (entry.isFile() && /\.(tsx|ts|jsx|js)$/.test(entry.name)) {
      if (fullPath.includes('audit-copy.ts') || fullPath.includes('.test.')) continue;

      const content = await fs.readFile(fullPath, 'utf-8');

      // Check forbidden words
      for (const word of FORBIDDEN_WORDS) {
        if (content.includes(word)) {
          violations.push(`File ${fullPath} contains forbidden brand word: "${word}"`);
        }
      }

      // Check forbidden public prices
      for (const pattern of PRICE_PATTERNS) {
        if (pattern.test(content)) {
          violations.push(`File ${fullPath} contains unapproved public price pattern`);
        }
      }
    }
  }
}

async function run() {
  console.log('--- Running AppWebino Strict Brand Copy & Anti-Pricing Audit ---');
  const violations: string[] = [];

  const targetDirs = [
    path.resolve(process.cwd(), 'apps/pwa/src/app'),
    path.resolve(process.cwd(), 'apps/renderer/src/app'),
    path.resolve(process.cwd(), 'packages/site-templates/src'),
  ];

  for (const dir of targetDirs) {
    await scanDirectory(dir, violations);
  }

  if (violations.length > 0) {
    console.error('❌ Brand Copy Audit FAILED:');
    violations.forEach((v) => console.error(`  - ${v}`));
    process.exit(1);
  } else {
    console.log('✅ Brand Copy Audit PASSED! Zero instances of "تضمینی" or public prices detected.');
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
