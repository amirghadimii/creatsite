import fs from 'node:fs/promises';
import path from 'node:path';

const FORBIDDEN_DOMAINS = [
  'cdninstagram.com',
  'instagram.fna.fbcdn.net',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'cdnjs.cloudflare.com',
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
    } else if (entry.isFile() && /\.(tsx|ts|js|jsx|html|css)$/.test(entry.name)) {
      if (fullPath.includes('.test.') || fullPath.includes('audit-assets.ts')) continue;
      const content = await fs.readFile(fullPath, 'utf-8');
      for (const domain of FORBIDDEN_DOMAINS) {
        if (content.includes(domain)) {
          // Ignore if in the audit script itself
          if (fullPath.includes('audit-assets.ts')) continue;
          violations.push(`File ${fullPath} contains forbidden domain: ${domain}`);
        }
      }
    }
  }
}

async function run() {
  console.log('--- Running Network Isolation & External Dependencies Audit ---');
  const violations: string[] = [];

  const targetDirs = [
    path.resolve(process.cwd(), 'apps'),
    path.resolve(process.cwd(), 'packages'),
  ];

  for (const dir of targetDirs) {
    await scanDirectory(dir, violations);
  }

  if (violations.length > 0) {
    console.error('❌ Network Isolation Audit FAILED:');
    violations.forEach((v) => console.error(`  - ${v}`));
    process.exit(1);
  } else {
    console.log('✅ Network Isolation Audit PASSED! Zero external CDN / Instagram hotlinks detected.');
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
