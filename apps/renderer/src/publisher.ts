import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import type { SiteProjectConfig } from '@instasite/shared';
import { SiteRenderer } from '@instasite/site-templates';
import { getSiteConfig, resolveSitesStorageDir } from './lib/config-loader';

export interface PublishSiteOptions {
  baseDomain?: string;
  storageDir?: string;
}

export interface PublishSiteResult {
  handle: string;
  slug: string;
  publicUrl: string;
  publishedDir: string;
  publishedAt: string;
  files: string[];
  config: SiteProjectConfig;
}

/**
 * Callable publish step:
 * 1. Takes a handle and reads its current SiteProjectConfig (the version site-config.json points at).
 * 2. Renders static output into storage/sites/{handle}/published/:
 *    - index.html (with LocalBusiness schema ONLY from real fields, no invented NAP)
 *    - Local assets copied into published/assets/
 *    - manifest.webmanifest + sw.js for PWA
 *    - styles.css for standalone styling
 * 3. Updates publish.status with real timestamp + public URL {slug}.{BASE_DOMAIN}.
 */
export async function publishSite(
  handle: string,
  options?: PublishSiteOptions
): Promise<PublishSiteResult> {
  const cleanHandle = handle.trim().replace(/^@/, '').toLowerCase();
  if (!cleanHandle) {
    throw new Error('A valid handle is required for publishing.');
  }

  const baseStorageDir = resolveSitesStorageDir(options?.storageDir);
  const siteDir = path.join(baseStorageDir, cleanHandle);

  // 1. Read current config (respects versioned pointer)
  const siteData = await getSiteConfig(cleanHandle, baseStorageDir);
  if (!siteData) {
    throw new Error(`Cannot publish: site configuration not found for handle "${cleanHandle}".`);
  }

  const { config, version, sourceHandle } = siteData;

  // 2. Resolve domain, slug and public URL
  const baseDomain = (options?.baseDomain || process.env.BASE_DOMAIN || 'pwacreat.ir').toLowerCase();
  const slug = config.publish?.subdomain || cleanHandle;
  const publicUrl = `https://${slug}.${baseDomain}`;
  const publishedAt = new Date().toISOString();

  // 3. Mark publish.status with real timestamp and public URL
  // Extra fields (publishedAt, publicUrl) are stored in the JSON wrapper, not in SiteProjectConfig type
  config.publish = {
    mode: config.publish?.mode || 'subdomain',
    subdomain: slug,
    customDomain: config.publish?.customDomain || null,
    ownerPhone: config.publish?.ownerPhone || null,
    consentAcceptedAt: config.publish?.consentAcceptedAt || publishedAt,
    status: 'live',
  };

  // Persist updated status back to site-config.json
  const siteConfigPath = path.join(siteDir, 'site-config.json');
  try {
    const rawExisting = await fsp.readFile(siteConfigPath, 'utf8');
    const parsedExisting = JSON.parse(rawExisting);
    const updatedPayload = {
      ...parsedExisting,
      config,
      currentVersion: version,
      publishedAt,
      publicUrl,
    };
    await fsp.writeFile(siteConfigPath, JSON.stringify(updatedPayload, null, 2), 'utf8');
  } catch (err) {
    console.warn(`[publisher] Could not update site-config.json on disk:`, err);
  }

  // 4. Create published directory
  const publishedDir = path.join(siteDir, 'published');
  await fsp.mkdir(publishedDir, { recursive: true });

  const generatedFiles: string[] = [];

  // 5. Copy local assets into published/assets/ and published/storage/sites/{handle}/assets/
  const srcAssetsDir = path.join(siteDir, 'assets');
  const destAssetsDir = path.join(publishedDir, 'assets');
  const destCompatDir = path.join(publishedDir, 'storage', 'sites', cleanHandle, 'assets');

  await fsp.mkdir(destAssetsDir, { recursive: true });
  await fsp.mkdir(destCompatDir, { recursive: true });

  if (fs.existsSync(srcAssetsDir)) {
    const assetFiles = await fsp.readdir(srcAssetsDir);
    for (const file of assetFiles) {
      const srcFile = path.join(srcAssetsDir, file);
      const stat = await fsp.stat(srcFile);
      if (stat.isFile()) {
        await fsp.copyFile(srcFile, path.join(destAssetsDir, file));
        await fsp.copyFile(srcFile, path.join(destCompatDir, file));
        generatedFiles.push(`assets/${file}`);
      }
    }
  }

  // 6. Render static markup using React DOM Server
  let renderedMarkup = ReactDOMServer.renderToStaticMarkup(
    React.createElement(SiteRenderer, { config })
  );

  // In the static HTML bundle, rewrite absolute /storage/sites/{handle}/assets/ to relative assets/
  // so that any local static server serving the published folder loads images properly.
  const assetRegex = new RegExp(`/storage/sites/${cleanHandle}/assets/`, 'g');
  renderedMarkup = renderedMarkup.replace(assetRegex, 'assets/');

  // 7. Construct Schema.org LocalBusiness JSON-LD strictly from real config fields (no invented NAP)
  const jsonLd: Record<string, any> = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: config.business.name,
    url: publicUrl,
  };

  if (config.business.tagline || config.business.about) {
    jsonLd.description = config.business.tagline || config.business.about;
  }

  const mediaImg = config.business.heroImage || config.business.logo;
  if (mediaImg) {
    jsonLd.image = mediaImg.startsWith('http')
      ? mediaImg
      : `${publicUrl}${mediaImg.startsWith('/') ? '' : '/'}${mediaImg}`;
  }

  // Only real NAP fields
  if (config.business.phones && config.business.phones.length > 0 && config.business.phones[0]) {
    jsonLd.telephone = config.business.phones[0];
  }

  if (
    config.business.addresses &&
    config.business.addresses.length > 0 &&
    config.business.addresses[0]?.text
  ) {
    jsonLd.address = {
      '@type': 'PostalAddress',
      streetAddress: config.business.addresses[0].text,
      addressCountry: 'IR',
    };
  }

  // 8. Generate PWA manifest (manifest.webmanifest)
  const shortName = config.business.name.length > 16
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
      {
        src: 'assets/logo.webp',
        sizes: '192x192',
        type: 'image/webp',
      },
      {
        src: 'assets/logo.webp',
        sizes: '512x512',
        type: 'image/webp',
      },
    ],
  };

  const manifestPath = path.join(publishedDir, 'manifest.webmanifest');
  await fsp.writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  generatedFiles.push('manifest.webmanifest');

  // Also write manifest.json for compatibility
  await fsp.writeFile(path.join(publishedDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  generatedFiles.push('manifest.json');

  // 9. Generate PWA service worker (sw.js)
  const swCode = `/**
 * PWA Service Worker for ${config.business.name}
 * Generated by Instasite Publisher at ${publishedAt}
 */

const CACHE_NAME = 'site-cache-${cleanHandle}-v${version}';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './styles.css',
  './assets/logo.webp'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});
`;
  const swPath = path.join(publishedDir, 'sw.js');
  await fsp.writeFile(swPath, swCode, 'utf8');
  generatedFiles.push('sw.js');

  // 10. Extract / produce styles.css
  let cssContent = '';
  // Check if .next built css exists
  const nextCssDir = path.resolve(process.cwd(), 'apps/renderer/.next/static/css');
  const moduleDir = path.dirname(fileURLToPath(import.meta.url));
  const localNextCssDir = path.resolve(moduleDir, '../.next/static/css');

  for (const checkDir of [nextCssDir, localNextCssDir]) {
    if (fs.existsSync(checkDir)) {
      const files = await fsp.readdir(checkDir);
      const cssFile = files.find((f) => f.endsWith('.css'));
      if (cssFile) {
        cssContent = await fsp.readFile(path.join(checkDir, cssFile), 'utf8');
        break;
      }
    }
  }

  // Base fallback CSS if .next is not built
  if (!cssContent) {
    cssContent = `
*, ::before, ::after { box-sizing: border-box; border-width: 0; border-style: solid; }
html { line-height: 1.5; -webkit-text-size-adjust: 100%; font-family: ui-sans-serif, system-ui, sans-serif; }
body { margin: 0; line-height: inherit; direction: rtl; }
img { display: block; max-width: 100%; height: auto; }
.instasite-root { width: 100%; min-height: 100vh; }
`;
  }

  const stylesPath = path.join(publishedDir, 'styles.css');
  await fsp.writeFile(stylesPath, cssContent, 'utf8');
  generatedFiles.push('styles.css');

  // 11. Generate complete index.html
  const pageTitle = `${config.business.name} | وب‌سایت رسمی`;
  const pageDesc = config.business.tagline || config.business.about || config.business.name;
  const themeColor = config.design.tokens['--color-primary'] || '#0F2744';

  const htmlDoc = `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(pageTitle)}</title>
  <meta name="description" content="${escapeHtml(pageDesc)}">
  <link rel="canonical" href="${publicUrl}">
  <link rel="manifest" href="manifest.webmanifest">
  <meta name="theme-color" content="${themeColor}">

  <!-- OpenGraph -->
  <meta property="og:title" content="${escapeHtml(pageTitle)}">
  <meta property="og:description" content="${escapeHtml(pageDesc)}">
  <meta property="og:url" content="${publicUrl}">
  <meta property="og:site_name" content="${escapeHtml(config.business.name)}">
  <meta property="og:locale" content="fa_IR">
  <meta property="og:type" content="website">
  ${config.business.heroImage ? `<meta property="og:image" content="${publicUrl}/assets/hero.webp">` : ''}

  <!-- Styles -->
  <link rel="stylesheet" href="styles.css">

  <!-- Schema.org LocalBusiness JSON-LD -->
  <script type="application/ld+json">
${JSON.stringify(jsonLd, null, 2)}
  </script>
</head>
<body class="bg-slate-50 text-slate-900 antialiased font-sans">
  <div id="root">
${renderedMarkup}
  </div>

  <!-- PWA Service Worker Registration -->
  <script>
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function() {
        navigator.serviceWorker.register('sw.js').catch(function(err) {
          console.warn('SW registration failed:', err);
        });
      });
    }
  </script>
</body>
</html>`;

  const htmlPath = path.join(publishedDir, 'index.html');
  await fsp.writeFile(htmlPath, htmlDoc, 'utf8');
  generatedFiles.push('index.html');

  // Also mirror to secondary storage root if it exists (e.g. packages/crawler/storage/sites vs storage/sites)
  const candidateRoots = [
    path.resolve(process.cwd(), 'packages/crawler/storage/sites'),
    path.resolve(process.cwd(), 'storage/sites'),
    path.resolve(process.cwd(), '../../packages/crawler/storage/sites'),
    path.resolve(process.cwd(), '../crawler/storage/sites'),
  ];
  for (const candidate of candidateRoots) {
    if (fs.existsSync(candidate) && path.resolve(candidate) !== path.resolve(baseStorageDir)) {
      const secondarySiteDir = path.join(candidate, cleanHandle);
      if (fs.existsSync(secondarySiteDir)) {
        const secondaryPublished = path.join(secondarySiteDir, 'published');
        try {
          await copyRecursive(publishedDir, secondaryPublished);
          // also sync site-config.json
          const secSiteConfig = path.join(secondarySiteDir, 'site-config.json');
          if (fs.existsSync(siteConfigPath)) {
            await fsp.copyFile(siteConfigPath, secSiteConfig);
          }
        } catch (syncErr) {
          console.warn('[publisher] Secondary mirror warning:', syncErr);
        }
      }
    }
  }

  return {
    handle: cleanHandle,
    slug,
    publicUrl,
    publishedDir,
    publishedAt,
    files: generatedFiles,
    config,
  };
}

async function copyRecursive(src: string, dest: string): Promise<void> {
  await fsp.mkdir(dest, { recursive: true });
  const entries = await fsp.readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      await copyRecursive(srcPath, destPath);
    } else {
      await fsp.copyFile(srcPath, destPath);
    }
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
