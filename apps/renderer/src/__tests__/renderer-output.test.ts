/**
 * renderer-output.test.ts
 *
 * Task 4.1 Req 4: Renderer test with a fixture config.
 * Proves that:
 *  - The rendered HTML carries the fixture's real data (name, services, gallery).
 *  - No sample/hardcoded data ('doctor.jabbari', 'cafe_nemooneh', fallbackConfig) appears.
 *  - The correct template and palette tokens are applied.
 *  - publish step generates index.html with fixture data and no sample strings.
 *
 * Run from monorepo root:
 *   cd packages/site-templates && node_modules/.bin/tsx --test ../../apps/renderer/src/__tests__/renderer-output.test.ts
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import fsp from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { SiteProjectConfig } from '@instasite/shared';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// scripts/ is at ../../scripts from __tests__/
const SCRIPTS_DIR = path.resolve(__dirname, '..', '..', 'scripts');

// ── Fixture config ────────────────────────────────────────────────────────────
const FIXTURE_HANDLE = 'fixture-corp';
const FIXTURE_CONFIG: SiteProjectConfig = {
  projectId: 'test-fixture-001',
  tier: 'fast',
  isSample: false,
  business: {
    handle: FIXTURE_HANDLE,
    vertical: 'corporate',
    name: 'شرکت آزمایشی فیکسچر',
    tagline: 'تگ‌لاین تست اتوماتیک',
    about: 'درباره شرکت آزمایشی',
    brandTone: '',
    logo: `/storage/sites/${FIXTURE_HANDLE}/assets/logo.webp`,
    heroImage: `/storage/sites/${FIXTURE_HANDLE}/assets/hero.webp`,
    phones: ['09111111111'],
    whatsapp: null,
    socials: { instagram: FIXTURE_HANDLE, telegram: null },
    addresses: [{ branch: 'دفتر مرکزی', text: 'تهران، خیابان تست' }],
    services: Array.from({ length: 12 }, (_, i) => ({
      id: `svc-fixture-${i + 1}`,
      title: `خدمت آزمایشی ${i + 1}`,
      description: `توضیح خدمت ${i + 1}`,
      image: `/storage/sites/${FIXTURE_HANDLE}/assets/service-${i + 1}.webp`,
    })),
    gallery: Array.from(
      { length: 12 },
      (_, i) => `/storage/sites/${FIXTURE_HANDLE}/assets/post-${i + 1}.webp`
    ),
    faqs: [{ question: 'سوال آزمایشی؟', answer: 'جواب آزمایشی.' }],
  },
  design: {
    template: 'modern',
    paletteId: 'navy-silver',
    tokens: {
      '--color-primary': '#0F2744',
      '--color-secondary': '#3B82F6',
      '--color-bg': '#F8FAFC',
      '--color-surface': '#FFFFFF',
      '--color-text': '#0F172A',
    },
    customLayoutSpec: null,
  },
  sectionsOrder: [
    { key: 'hero', enabled: true },
    { key: 'services', enabled: true },
    { key: 'gallery', enabled: true },
    { key: 'steps', enabled: false },
    { key: 'testimonials', enabled: false },
    { key: 'faq', enabled: true },
    { key: 'booking', enabled: false },
    { key: 'contact', enabled: true },
  ],
  studioMeta: { aiEditsUsed: 0, aiEditsLimit: 3, showAppwebinoBadge: true },
  publish: {
    mode: 'subdomain',
    subdomain: FIXTURE_HANDLE,
    customDomain: null,
    ownerPhone: null,
    consentAcceptedAt: null,
    status: 'draft',
  },
};

const FORBIDDEN_STRINGS = [
  'doctor.jabbari',
  'cafe_nemooneh',
  'کلینیک تخصصی دکتر علیرضا جباری',
  'doctorjabbari',
  'sample-live-project',
  'fallbackConfig',
];

// ── Test suite ────────────────────────────────────────────────────────────────
describe('Renderer output — fixture config', () => {
  let html = '';

  it('renders without throwing', async () => {
    // Dynamic import so tsx can resolve workspace packages
    const { SiteRenderer } = await import('@instasite/site-templates');
    html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(SiteRenderer, { config: FIXTURE_CONFIG })
    );
    assert.ok(html.length > 0, 'Rendered HTML must be non-empty');
  });

  it('carries the fixture business name', () => {
    assert.ok(
      html.includes('شرکت آزمایشی فیکسچر'),
      'HTML must contain fixture business name'
    );
  });

  it('carries all 12 service titles', () => {
    for (let i = 1; i <= 12; i++) {
      assert.ok(
        html.includes(`خدمت آزمایشی ${i}`),
        `HTML must contain service title ${i}`
      );
    }
  });

  it('contains 12 gallery image references', () => {
    let galleryCount = 0;
    for (let i = 1; i <= 12; i++) {
      if (html.includes(`post-${i}.webp`)) galleryCount++;
    }
    assert.ok(galleryCount >= 12, `Expected 12 gallery refs, found ${galleryCount}`);
  });

  it('applies navy-silver palette tokens in styles', () => {
    // SiteRenderer inlines CSS vars via style attribute
    assert.ok(html.includes('#0F2744') || html.includes('0F2744'), 'Primary navy color must appear');
  });

  it('contains no forbidden sample/hardcoded strings', () => {
    for (const forbidden of FORBIDDEN_STRINGS) {
      assert.ok(
        !html.includes(forbidden),
        `HTML must NOT contain "${forbidden}" — found sample data in render path`
      );
    }
  });

  it('contains the fixture tagline', () => {
    assert.ok(html.includes('تگ‌لاین تست اتوماتیک'), 'HTML must include fixture tagline');
  });
});

describe('Publish step — fixture config generates correct output', () => {
  let tmpDir = '';
  let publishedDir = '';
  let indexHtml = '';

  it('sets up fixture storage directory', async () => {
    tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'instasite-test-'));
    const siteDir = path.join(tmpDir, FIXTURE_HANDLE);
    const assetsDir = path.join(siteDir, 'assets');
    await fsp.mkdir(assetsDir, { recursive: true });

    // Write fixture site-config.json (SiteConfigWithMeta wrapper format)
    const payload = {
      config: FIXTURE_CONFIG,
      sourceHandle: FIXTURE_HANDLE,
      fetchedAt: new Date().toISOString(),
      isDemo: false,
    };
    await fsp.writeFile(
      path.join(siteDir, 'site-config.json'),
      JSON.stringify(payload, null, 2),
      'utf8'
    );

    // Write a minimal logo.webp placeholder (1x1 white WebP)
    const minimalWebp = Buffer.from(
      'UklGRlYAAABXRUJQVlA4IEoAAADQAQCdASoBAAEAAUAmJaQCdAEO/gHOAAD++Hf/UQAAAA==',
      'base64'
    );
    await fsp.writeFile(path.join(assetsDir, 'logo.webp'), minimalWebp);
    await fsp.writeFile(path.join(assetsDir, 'hero.webp'), minimalWebp);

    publishedDir = path.join(siteDir, 'published');
    assert.ok(fs.existsSync(path.join(siteDir, 'site-config.json')), 'fixture site-config.json must exist');
  });

  it('runs publish-site script without error', async () => {
    // Run the publish-site script directly via its exported logic
    // We import the publisher module inline to avoid subprocess complexity
    const { publishSite } = await import('../publisher.js');
    const result = await publishSite(FIXTURE_HANDLE, {
      baseDomain: 'test.local',
      storageDir: tmpDir,
    });

    assert.strictEqual(result.handle, FIXTURE_HANDLE);
    assert.ok(result.publicUrl.includes(FIXTURE_HANDLE));
    assert.ok(result.files.includes('index.html'));
    assert.ok(result.files.includes('manifest.webmanifest'));
    assert.ok(result.files.includes('sw.js'));
    assert.ok(result.files.includes('styles.css'));
    assert.strictEqual(result.config.business.services.length, 12);
  });

  it('published index.html contains fixture data and no sample data', async () => {
    const indexPath = path.join(publishedDir, 'index.html');
    assert.ok(fs.existsSync(indexPath), 'index.html must exist in published/');
    indexHtml = await fsp.readFile(indexPath, 'utf8');

    // Must contain real fixture data
    assert.ok(indexHtml.includes('شرکت آزمایشی فیکسچر'), 'index.html must have fixture name');
    assert.ok(indexHtml.includes('تگ‌لاین تست اتوماتیک'), 'index.html must have fixture tagline');

    // Must NOT contain sample data
    for (const forbidden of FORBIDDEN_STRINGS) {
      assert.ok(
        !indexHtml.includes(forbidden),
        `index.html must NOT contain "${forbidden}"`
      );
    }
  });

  it('published manifest.webmanifest contains real site name', async () => {
    const manifestPath = path.join(publishedDir, 'manifest.webmanifest');
    assert.ok(fs.existsSync(manifestPath), 'manifest.webmanifest must exist');
    const manifestJson = JSON.parse(await fsp.readFile(manifestPath, 'utf8'));
    assert.strictEqual(manifestJson.name, FIXTURE_CONFIG.business.name);
    assert.ok(manifestJson.theme_color, 'manifest must have theme_color');
  });

  it('published sw.js exists and is non-empty', async () => {
    const swPath = path.join(publishedDir, 'sw.js');
    assert.ok(fs.existsSync(swPath), 'sw.js must exist');
    const sw = await fsp.readFile(swPath, 'utf8');
    assert.ok(sw.includes('serviceWorker') || sw.includes('fetch') || sw.includes('install'));
  });

  it('schema JSON-LD in index.html has real name and no invented address', () => {
    // Extract ld+json block
    const match = indexHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    if (match) {
      const schema = JSON.parse(match[1]);
      assert.strictEqual(schema.name, FIXTURE_CONFIG.business.name);
      // Should have telephone (we provided one)
      assert.strictEqual(schema.telephone, '09111111111');
      // Address should come from fixture (not invented)
      assert.ok(schema.address?.streetAddress?.includes('تهران'), 'address must be from fixture');
      // Must NOT have priceRange (we never invent it)
      assert.strictEqual(schema.priceRange, undefined, 'priceRange must not be invented');
    }
  });

  it('cleans up temp directory', async () => {
    if (tmpDir) {
      await fsp.rm(tmpDir, { recursive: true, force: true });
    }
    assert.ok(true, 'cleanup done');
  });
});
