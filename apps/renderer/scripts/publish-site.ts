#!/usr/bin/env node
/**
 * publish-site.ts
 *
 * Callable publish step (Task 4.1 Req 2).
 * Usage:  tsx scripts/publish-site.ts <handle> [--base-domain=pwacreat.ir] [--storage-dir=../../storage/sites]
 *
 * What it does:
 *  1. Reads storage/sites/{handle}/site-config.json (the version site-config.json points at).
 *  2. Renders static HTML via ReactDOMServer with the config's template + palette (no hardcoded data).
 *  3. Writes into storage/sites/{handle}/published/:
 *       index.html, manifest.webmanifest, manifest.json, sw.js, styles.css,
 *       assets/ (local WebP copies at both assets/ and storage/sites/{handle}/assets/ for path compat)
 *  4. LocalBusiness JSON-LD schema populated ONLY from real config fields — no invented NAP/schema data.
 *  5. Updates publish.status = 'live', sets real timestamp and publicUrl = {slug}.{BASE_DOMAIN}.
 *  6. Writes publish summary to storage/sites/{handle}/publish-status.json.
 *
 * Run from monorepo root:
 *   cd packages/site-templates && node_modules/.bin/tsx ../../apps/renderer/scripts/publish-site.ts appwebino
 *   OR from anywhere:
 *   pnpm --filter @instasite/site-templates exec tsx ../../apps/renderer/scripts/publish-site.ts appwebino
 */

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import type { SiteProjectConfig } from '@instasite/shared';

// resolve __dirname equivalent in ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// scripts/ -> apps/renderer/ -> apps/ -> PWACREATWEb (monorepo root)
const MONOREPO_ROOT = path.resolve(__dirname, '..', '..', '..');

// ── argument parsing ──────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const handleArg = args.find((a) => !a.startsWith('--'));
if (!handleArg) {
  console.error('Usage: publish-site.ts <handle> [--base-domain=pwacreat.ir] [--storage-dir=path]');
  process.exit(1);
}

const baseDomainArg = args.find((a) => a.startsWith('--base-domain='))?.split('=')[1];
const storageDirArg = args.find((a) => a.startsWith('--storage-dir='))?.split('=')[1];

const BASE_DOMAIN = baseDomainArg || process.env.BASE_DOMAIN || 'pwacreat.ir';
const STORAGE_ROOT = storageDirArg
  ? path.resolve(storageDirArg)
  : path.join(MONOREPO_ROOT, 'storage', 'sites');

async function main() {
  const cleanHandle = handleArg!.trim().replace(/^@/, '').toLowerCase();
  console.log(`\n[publish] Handle: @${cleanHandle}`);
  console.log(`[publish] Storage root: ${STORAGE_ROOT}`);
  console.log(`[publish] Base domain: ${BASE_DOMAIN}`);

  // 1. Load site-config.json
  const siteDir = path.join(STORAGE_ROOT, cleanHandle);
  const configPath = path.join(siteDir, 'site-config.json');

  if (!fs.existsSync(configPath)) {
    console.error(`[publish] ERROR: site-config.json not found at ${configPath}`);
    process.exit(1);
  }

  const raw = await fsp.readFile(configPath, 'utf8');
  const data = JSON.parse(raw);

  // Extract the canonical SiteProjectConfig from the wrapper
  let config: SiteProjectConfig = data.config ?? (data.projectId ? data : null);
  if (!config || !config.business || !config.design) {
    console.error('[publish] ERROR: site-config.json does not contain a valid SiteProjectConfig at .config');
    process.exit(1);
  }

  // Guard: reject sample/demo configs
  if (config.business.handle === 'doctor.jabbari' || config.business.handle === 'cafe_nemooneh') {
    console.error(`[publish] ERROR: refusing to publish sample config for handle "${config.business.handle}"`);
    process.exit(1);
  }

  console.log(`[publish] Site: ${config.business.name}`);
  console.log(`[publish] Template: ${config.design.template}, Palette: ${config.design.paletteId}`);
  console.log(`[publish] Services: ${config.business.services.length}, Gallery: ${config.business.gallery.length}`);

  // 2. Determine slug and public URL
  const slug = config.publish?.subdomain || cleanHandle;
  const publicUrl = `https://${slug}.${BASE_DOMAIN}`;
  const publishedAt = new Date().toISOString();

  console.log(`[publish] Public URL: ${publicUrl}`);

  // 3. Render site using SiteRenderer (dynamic import to handle ESM)
  const { SiteRenderer } = await import('@instasite/site-templates');

  let renderedMarkup: string;
  try {
    renderedMarkup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(SiteRenderer, { config })
    );
  } catch (err) {
    console.error('[publish] ERROR during renderToStaticMarkup:', err);
    process.exit(1);
  }
  console.log(`[publish] Rendered HTML: ${renderedMarkup.length} bytes`);

  // 4. Create published directory structure
  const publishedDir = path.join(siteDir, 'published');
  const publishedAssetsDir = path.join(publishedDir, 'assets');
  const publishedCompatDir = path.join(publishedDir, 'storage', 'sites', cleanHandle, 'assets');

  await fsp.mkdir(publishedAssetsDir, { recursive: true });
  await fsp.mkdir(publishedCompatDir, { recursive: true });

  const generatedFiles: string[] = [];

  // 5. Copy local WebP assets
  const srcAssetsDir = path.join(siteDir, 'assets');
  if (fs.existsSync(srcAssetsDir)) {
    const assetFiles = await fsp.readdir(srcAssetsDir);
    for (const file of assetFiles) {
      const srcFile = path.join(srcAssetsDir, file);
      const stat = await fsp.stat(srcFile);
      if (stat.isFile()) {
        await fsp.copyFile(srcFile, path.join(publishedAssetsDir, file));
        await fsp.copyFile(srcFile, path.join(publishedCompatDir, file));
        generatedFiles.push(`assets/${file}`);
      }
    }
    console.log(`[publish] Copied ${generatedFiles.length} asset files`);
  } else {
    console.warn(`[publish] WARN: No assets directory at ${srcAssetsDir}`);
  }

  // 6. Rewrite asset paths in rendered markup
  // /storage/sites/{handle}/assets/foo.webp -> assets/foo.webp (for standalone HTML)
  const assetRegex = new RegExp(`/storage/sites/${cleanHandle}/assets/`, 'g');
  const localMarkup = renderedMarkup.replace(assetRegex, 'assets/');

  // 7. Build LocalBusiness JSON-LD ONLY from real config fields (no invented NAP)
  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: config.business.name,
    url: publicUrl,
  };
  if (config.business.tagline) jsonLd.description = config.business.tagline;
  else if (config.business.about) jsonLd.description = config.business.about;
  if (config.business.heroImage)
    jsonLd.image = `${publicUrl}/assets/hero.webp`;
  if (config.business.phones?.length > 0)
    jsonLd.telephone = config.business.phones[0];
  if (config.business.addresses?.length > 0)
    jsonLd.address = {
      '@type': 'PostalAddress',
      streetAddress: config.business.addresses[0].text,
      addressCountry: 'IR',
    };

  // 8. PWA manifest
  const shortName =
    config.business.name.length > 16
      ? config.business.name.split(' ')[0] || config.business.name.slice(0, 16)
      : config.business.name;

  const manifest = {
    name: config.business.name,
    short_name: shortName,
    description: config.business.tagline || config.business.about || config.business.name,
    start_url: './',
    scope: './',
    display: 'standalone',
    background_color: config.design.tokens['--color-bg'] || '#F8FAFC',
    theme_color: config.design.tokens['--color-primary'] || '#0F2744',
    dir: 'rtl',
    lang: 'fa',
    icons: [
      { src: 'assets/logo.webp', sizes: '192x192', type: 'image/webp' },
      { src: 'assets/logo.webp', sizes: '512x512', type: 'image/webp' },
    ],
  };

  await fsp.writeFile(
    path.join(publishedDir, 'manifest.webmanifest'),
    JSON.stringify(manifest, null, 2),
    'utf8'
  );
  await fsp.writeFile(
    path.join(publishedDir, 'manifest.json'),
    JSON.stringify(manifest, null, 2),
    'utf8'
  );
  generatedFiles.push('manifest.webmanifest', 'manifest.json');

  // 9. Service worker (sw.js)
  const version = (data as any).currentVersion ?? 1;
  const swCode = `/**
 * PWA Service Worker for ${config.business.name}
 * Generated: ${publishedAt}
 */
const CACHE_NAME = 'site-cache-${cleanHandle}-v${version}';
const CORE_ASSETS = ['./', './index.html', './manifest.webmanifest', './styles.css', './assets/logo.webp'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(CORE_ASSETS).catch(() => {})));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request).then((cached) => cached || fetch(e.request)));
});
`;
  await fsp.writeFile(path.join(publishedDir, 'sw.js'), swCode, 'utf8');
  generatedFiles.push('sw.js');

  // 10. styles.css — minimal RTL base styles
  const cssVars = Object.entries(config.design.tokens)
    .map(([k, v]) => `  ${k}: ${v};`)
    .join('\n');

  const styles = `/* Generated by Instasite Publisher — ${publishedAt} */
:root {
${cssVars}
}
*, ::before, ::after { box-sizing: border-box; border-width: 0; border-style: solid; }
html { line-height: 1.5; -webkit-text-size-adjust: 100%; }
body { margin: 0; line-height: inherit; direction: rtl; font-family: 'Vazirmatn', ui-sans-serif, system-ui, sans-serif; }
img { display: block; max-width: 100%; height: auto; }
a { color: inherit; text-decoration: inherit; }
.instasite-root { width: 100%; min-height: 100vh; }
`;
  await fsp.writeFile(path.join(publishedDir, 'styles.css'), styles, 'utf8');
  generatedFiles.push('styles.css');

  // 11. Full index.html
  const pageTitle = `${config.business.name} | وب‌سایت رسمی`;
  const pageDesc = config.business.tagline || config.business.about || config.business.name;
  const themeColor = config.design.tokens['--color-primary'] || '#0F2744';

  const html = `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(pageTitle)}</title>
  <meta name="description" content="${esc(pageDesc)}">
  <link rel="canonical" href="${publicUrl}">
  <link rel="manifest" href="manifest.webmanifest">
  <meta name="theme-color" content="${themeColor}">
  <meta property="og:title" content="${esc(pageTitle)}">
  <meta property="og:description" content="${esc(pageDesc)}">
  <meta property="og:url" content="${publicUrl}">
  <meta property="og:site_name" content="${esc(config.business.name)}">
  <meta property="og:locale" content="fa_IR">
  <meta property="og:type" content="website">
  ${config.business.heroImage ? `<meta property="og:image" content="${publicUrl}/assets/hero.webp">` : ''}
  <link rel="stylesheet" href="styles.css">
  <script type="application/ld+json">
${JSON.stringify(jsonLd, null, 2)}
  </script>
</head>
<body>
  <div id="root">
${localMarkup}
  </div>
  <script>
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function() {
        navigator.serviceWorker.register('sw.js').catch(function(e) { console.warn('SW failed:', e); });
      });
    }
  </script>
</body>
</html>`;

  await fsp.writeFile(path.join(publishedDir, 'index.html'), html, 'utf8');
  generatedFiles.push('index.html');

  // 12. Update publish.status in site-config.json
  const updatedConfig: SiteProjectConfig = {
    ...config,
    publish: {
      ...config.publish,
      status: 'live',
    },
  };

  const updatedPayload = {
    ...data,
    config: updatedConfig,
    publishedAt,
    publicUrl,
  };
  await fsp.writeFile(configPath, JSON.stringify(updatedPayload, null, 2), 'utf8');

  // 13. Write publish-status.json summary
  const statusRecord = {
    handle: cleanHandle,
    slug,
    publicUrl,
    publishedAt,
    version,
    fileCount: generatedFiles.length,
    files: generatedFiles,
    template: config.design.template,
    paletteId: config.design.paletteId,
    serviceCount: config.business.services.length,
    galleryCount: config.business.gallery.length,
  };
  await fsp.writeFile(
    path.join(siteDir, 'publish-status.json'),
    JSON.stringify(statusRecord, null, 2),
    'utf8'
  );

  console.log('\n[publish] ✅ Done!');
  console.log(`[publish] Published dir: ${publishedDir}`);
  console.log(`[publish] Public URL: ${publicUrl}`);
  console.log(`[publish] Files generated: ${generatedFiles.length}`);
  console.log(`[publish] Summary: storage/sites/${cleanHandle}/publish-status.json\n`);
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

main().catch((err) => {
  console.error('[publish] FATAL:', err);
  process.exit(1);
});
