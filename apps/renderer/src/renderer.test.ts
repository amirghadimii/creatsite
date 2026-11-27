import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import type { SiteProjectConfig } from '@instasite/shared';
import { SiteRenderer } from '@instasite/site-templates';
import { getSiteConfig } from './lib/config-loader.js';
import { publishSite } from './publisher.js';

describe('Renderer & Publisher Tests', () => {
  let tempStorageDir: string;
  const fixtureHandle = 'fixture_dental_clinic';

  const fixtureConfig: SiteProjectConfig = {
    projectId: 'test-fixture-proj-1234',
    tier: 'fast',
    createdAt: '2026-11-25T14:00:00.000Z',
    updatedAt: '2026-11-25T14:00:00.000Z',
    isSample: false,
    business: {
      handle: fixtureHandle,
      vertical: 'dental',
      name: 'کلینیک دندانپزشکی دکتر ستوده',
      tagline: 'خدمات تخصصی ایمپلنت و زیبایی دندان در محیطی آرام و استاندارد',
      about: 'درباره کلینیک تخصصی دکتر ستوده',
      brandTone: 'پزشکی و تخصصی',
      logo: `/storage/sites/${fixtureHandle}/assets/logo.webp`,
      heroImage: `/storage/sites/${fixtureHandle}/assets/hero.webp`,
      phones: ['02188990011'],
      whatsapp: 'https://wa.me/989120001122',
      socials: {
        instagram: `https://instagram.com/${fixtureHandle}`,
        telegram: null,
      },
      addresses: [
        {
          branch: 'شعبه ونک',
          text: 'تهران، میدان ونک، خیابان نگار، پلاک ۲۴',
        },
      ],
      services: [
        {
          id: 'svc-dental-1',
          title: 'ایمپلنت دیجیتال بدون درد',
          description: 'جایگذاری ایمپلنت دندان با راهنمای جراحی سه‌بعدی',
          image: `/storage/sites/${fixtureHandle}/assets/service-1.webp`,
        },
        {
          id: 'svc-dental-2',
          title: 'لمینت سرامیکی و طراحی لبخند',
          description: 'اصلاح طرح لبخند با سرامیک‌های فوق نازک و با دوام',
          image: `/storage/sites/${fixtureHandle}/assets/service-2.webp`,
        },
      ],
      gallery: [
        `/storage/sites/${fixtureHandle}/assets/gallery-1.webp`,
        `/storage/sites/${fixtureHandle}/assets/gallery-2.webp`,
      ],
      faqs: [
        {
          question: 'طول عمر لمینت سرامیکی چقدر است؟',
          answer: 'در صورت رعایت بهداشت، بین ۱۰ تا ۱۵ سال ماندگاری دارد.',
        },
      ],
    },
    design: {
      template: 'minimal',
      paletteId: 'emerald-cream',
      tokens: {
        '--color-primary': '#0D5C46',
        '--color-secondary': '#D4AF37',
        '--color-bg': '#FAFAF5',
        '--color-surface': '#FFFFFF',
        '--color-text': '#14261C',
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
    studioMeta: {
      aiEditsUsed: 1,
      aiEditsLimit: 3,
      showAppwebinoBadge: true,
    },
    publish: {
      mode: 'subdomain',
      subdomain: fixtureHandle,
      customDomain: null,
      ownerPhone: null,
      consentAcceptedAt: '2026-11-25T14:00:00.000Z',
      status: 'draft',
    },
  };

  before(async () => {
    tempStorageDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'renderer-test-storage-'));
    const siteDir = path.join(tempStorageDir, fixtureHandle);
    const assetsDir = path.join(siteDir, 'assets');
    await fsp.mkdir(assetsDir, { recursive: true });

    // Create dummy webp files
    await fsp.writeFile(path.join(assetsDir, 'logo.webp'), Buffer.from('RIFF....WEBP'));
    await fsp.writeFile(path.join(assetsDir, 'hero.webp'), Buffer.from('RIFF....WEBP'));
    await fsp.writeFile(path.join(assetsDir, 'service-1.webp'), Buffer.from('RIFF....WEBP'));
    await fsp.writeFile(path.join(assetsDir, 'service-2.webp'), Buffer.from('RIFF....WEBP'));
    await fsp.writeFile(path.join(assetsDir, 'gallery-1.webp'), Buffer.from('RIFF....WEBP'));
    await fsp.writeFile(path.join(assetsDir, 'gallery-2.webp'), Buffer.from('RIFF....WEBP'));

    // Save site-config.json
    const siteConfigPayload = {
      config: fixtureConfig,
      sourceHandle: fixtureHandle,
      fetchedAt: '2026-11-25T14:00:00.000Z',
      isDemo: false,
      currentVersion: 1,
    };
    await fsp.writeFile(
      path.join(siteDir, 'site-config.json'),
      JSON.stringify(siteConfigPayload, null, 2),
      'utf8'
    );
  });

  after(async () => {
    try {
      await fsp.rm(tempStorageDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup errors
    }
  });

  it('should load fixture config cleanly without any sample data', async () => {
    const siteData = await getSiteConfig(fixtureHandle, tempStorageDir);
    assert.ok(siteData, 'Must successfully load fixture config');
    assert.equal(siteData.config.business.name, 'کلینیک دندانپزشکی دکتر ستوده');
    assert.equal(siteData.config.design.paletteId, 'emerald-cream');
    assert.equal(siteData.config.design.tokens['--color-primary'], '#0D5C46');
    assert.equal(siteData.config.business.services.length, 2);
  });

  it('should return null for unknown slug (supporting clean 404 page)', async () => {
    const siteData = await getSiteConfig('non-existent-handle-99999', tempStorageDir);
    assert.equal(siteData, null, 'Unknown slug must return null');
  });

  it('should publish fixture and produce static HTML containing fixture data and zero sample strings', async () => {
    const result = await publishSite(fixtureHandle, {
      storageDir: tempStorageDir,
      baseDomain: 'pwacreat.ir',
    });

    assert.equal(result.handle, fixtureHandle);
    assert.equal(result.publicUrl, `https://${fixtureHandle}.pwacreat.ir`);
    assert.ok(fs.existsSync(result.publishedDir));

    const htmlPath = path.join(result.publishedDir, 'index.html');
    assert.ok(fs.existsSync(htmlPath), 'index.html must exist in published output');
    const html = await fsp.readFile(htmlPath, 'utf8');

    // Fixture verification
    assert.ok(html.includes('کلینیک دندانپزشکی دکتر ستوده'), 'Must include fixture business name');
    assert.ok(html.includes('ایمپلنت دیجیتال بدون درد'), 'Must include fixture service 1');
    assert.ok(html.includes('لمینت سرامیکی و طراحی لبخند'), 'Must include fixture service 2');
    assert.ok(html.includes('--color-primary:#0D5C46'), 'Must apply fixture palette tokens');

    // Sample data purity check
    assert.equal(html.includes('doctor.jabbari'), false, 'Must NOT contain "doctor.jabbari"');
    assert.equal(html.includes('doctorjabbari'), false, 'Must NOT contain "doctorjabbari"');
    assert.equal(html.includes('cafe_nemooneh'), false, 'Must NOT contain "cafe_nemooneh"');
    assert.equal(html.includes('علیرضا جباری'), false, 'Must NOT contain sample doctor name');

    // Schema.org NAP check: fixture has phone and address, verify they are in schema
    assert.ok(html.includes('"telephone": "02188990011"'), 'Schema must include real phone');
    assert.ok(html.includes('تهران، میدان ونک، خیابان نگار، پلاک ۲۴'), 'Schema must include real address');
    assert.equal(html.includes('priceRange'), false, 'Schema must NOT invent priceRange');

    // PWA manifest & SW verification
    const manifestPath = path.join(result.publishedDir, 'manifest.webmanifest');
    assert.ok(fs.existsSync(manifestPath), 'manifest.webmanifest must exist');
    const manifest = JSON.parse(await fsp.readFile(manifestPath, 'utf8'));
    assert.equal(manifest.name, 'کلینیک دندانپزشکی دکتر ستوده');
    assert.equal(manifest.theme_color, '#0D5C46');

    const swPath = path.join(result.publishedDir, 'sw.js');
    assert.ok(fs.existsSync(swPath), 'sw.js must exist');
  });

  it('should verify real @appwebino config on disk renders modern template and navy-silver palette', async () => {
    const siteData = await getSiteConfig('appwebino');
    assert.ok(siteData, 'Real @appwebino config must exist on disk');
    assert.equal(siteData.config.business.name, 'طراحی سایت و سئو |اپ وبینو (appwebino)');
    assert.equal(siteData.config.design.template, 'modern');
    assert.equal(siteData.config.design.paletteId, 'navy-silver');
    assert.equal(siteData.config.business.services.length, 12);
  });
});
