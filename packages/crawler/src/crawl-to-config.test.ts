/**
 * crawl-to-config.test.ts
 *
 * Unit tests for the crawl → SiteProjectConfig mapper.
 * Uses a fixed PipelineExecutionResult fixture — no network calls, no disk I/O.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { crawlResultToSiteConfig, buildSiteConfigWithMeta } from './crawl-to-config.js';
import type { PipelineExecutionResult } from './pipeline.js';

// ─── Fixed fixture ────────────────────────────────────────────────────────────

function makeFixture(): PipelineExecutionResult {
  const handle = 'test_brand';
  const makePost = (shortcode: string, caption: string, idx: number) => ({
    id: `id-${shortcode}`,
    shortcode,
    type: 'image' as const,
    caption,
    imageUrl: `https://cdninstagram.com/fake/${shortcode}.jpg`, // CDN — must NOT appear in config
    isVideo: false,
    localPath: `D:/storage/sites/${handle}/assets/post-${shortcode}.webp`,
    publicUrl: `/storage/sites/${handle}/assets/post-${shortcode}.webp`,
    sizeBytes: 10000 + idx * 500,
  });

  return {
    handle,
    probe: {
      handle,
      fullName: 'Test Brand سرویس',
      biography: 'ما ارائه‌دهنده خدمات برتر هستیم\nتماس: 09123456789',
      profilePicUrl: 'https://cdninstagram.com/fake/profile.jpg',
      followerCount: 1500,
      followingCount: 100,
      postCount: 12,
      isPrivate: false,
      isVerified: false,
      externalUrl: 'https://testbrand.ir',
    },
    scraper: {
      posts: [
        makePost('AAA111', 'خدمت اول\nجزئیات بیشتر در لینک بیو', 0),
        makePost('BBB222', 'خدمت دوم — کیفیت بالا', 1),
        makePost('CCC333', 'گالری تصویر سوم', 2),
        makePost('DDD444', 'پروژه چهارم ما', 3),
        makePost('EEE555', '#هشتگ اول\nخدمت پنجم', 4),
        makePost('FFF666', 'خدمت ششم', 5),
        makePost('GGG777', 'عکس هفتم', 6),
        makePost('HHH888', 'عکس هشتم', 7),
        makePost('III999', 'عکس نهم', 8),
        makePost('JJJ000', 'عکس دهم', 9),
        makePost('KKK111', 'عکس یازدهم', 10),
        makePost('LLL222', 'عکس دوازدهم', 11),
      ],
      highlights: [
        { id: 'h1', title: 'خدمات' },
        { id: 'h2', title: 'درباره ما' },
      ],
      limitReason: undefined,
    },
    assets: {
      logo: {
        type: 'logo',
        fileName: 'logo.webp',
        localPath: `D:/storage/sites/${handle}/assets/logo.webp`,
        publicUrl: `/storage/sites/${handle}/assets/logo.webp`,
        width: 256,
        height: 256,
        sizeBytes: 8000,
      },
      hero: {
        type: 'hero',
        fileName: 'hero.webp',
        localPath: `D:/storage/sites/${handle}/assets/hero.webp`,
        publicUrl: `/storage/sites/${handle}/assets/hero.webp`,
        width: 1200,
        height: 630,
        sizeBytes: 45000,
      },
      cards: [],
      gallery: [],
    },
    cleanedBio: 'ما ارائه‌دهنده خدمات برتر هستیم',
    phones: ['09123456789'],
    addresses: [],
    whatsapp: 'https://wa.me/989123456789',
  };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('crawlResultToSiteConfig', () => {
  it('maps fullName → business.name', () => {
    const config = crawlResultToSiteConfig(makeFixture());
    assert.equal(config.business.name, 'Test Brand سرویس');
  });

  it('maps handle → business.handle and instagram social URL', () => {
    const config = crawlResultToSiteConfig(makeFixture());
    assert.equal(config.business.handle, 'test_brand');
    assert.equal(config.business.socials.instagram, 'https://www.instagram.com/test_brand/');
  });

  it('maps logo publicUrl → business.logo (local path only)', () => {
    const config = crawlResultToSiteConfig(makeFixture());
    assert.ok(config.business.logo.startsWith('/storage/'), `Expected local path, got: ${config.business.logo}`);
    assert.ok(!config.business.logo.includes('cdninstagram'), 'CDN URL must not appear in logo');
  });

  it('maps hero publicUrl → business.heroImage (local path only)', () => {
    const config = crawlResultToSiteConfig(makeFixture());
    assert.ok(config.business.heroImage.startsWith('/storage/'), `Expected local path, got: ${config.business.heroImage}`);
    assert.ok(!config.business.heroImage.includes('cdninstagram'), 'CDN URL must not appear in heroImage');
  });

  it('maps posts (up to 12) → services with local image paths', () => {
    const config = crawlResultToSiteConfig(makeFixture());
    assert.ok(config.business.services.length > 0, 'Must produce at least 1 service');
    assert.ok(config.business.services.length <= 12, 'Must produce at most 12 services');
    for (const svc of config.business.services) {
      assert.ok(svc.image.startsWith('/storage/'), `Service image must be local: ${svc.image}`);
      assert.ok(!svc.image.includes('cdninstagram'), 'CDN URL must not appear in service image');
    }
  });

  it('extracts first meaningful caption line as service title', () => {
    const config = crawlResultToSiteConfig(makeFixture());
    // Post 0 caption: 'خدمت اول\nجزئیات بیشتر در لینک بیو' → title = 'خدمت اول'
    assert.equal(config.business.services[0].title, 'خدمت اول');
    // Post 4 caption starts with hashtag '#هشتگ اول\nخدمت پنجم' → title = 'خدمت پنجم'
    assert.equal(config.business.services[4].title, 'خدمت پنجم');
  });

  it('maps ALL posts with local paths → gallery (12 items)', () => {
    const config = crawlResultToSiteConfig(makeFixture());
    assert.equal(config.business.gallery.length, 12);
    for (const url of config.business.gallery) {
      assert.ok(url.startsWith('/storage/'), `Gallery URL must be local: ${url}`);
      assert.ok(!url.includes('cdninstagram'), 'CDN URL must not appear in gallery');
    }
  });

  it('maps extracted phones → business.phones (never invents)', () => {
    const config = crawlResultToSiteConfig(makeFixture());
    assert.deepEqual(config.business.phones, ['09123456789']);
  });

  it('maps extracted whatsapp → business.whatsapp (never invents)', () => {
    const config = crawlResultToSiteConfig(makeFixture());
    assert.equal(config.business.whatsapp, 'https://wa.me/989123456789');
  });

  it('maps externalUrl → publish.customDomain', () => {
    const config = crawlResultToSiteConfig(makeFixture());
    assert.equal(config.publish.customDomain, 'https://testbrand.ir');
  });

  it('maps cleanedBio → business.about preserving line breaks', () => {
    const fixture = makeFixture();
    fixture.cleanedBio = 'خط اول بیوگرافی\nخط دوم توضیحات کسب و کار\nخط سوم درباره ما';
    const config = crawlResultToSiteConfig(fixture);
    assert.equal(config.business.about, 'خط اول بیوگرافی\nخط دوم توضیحات کسب و کار\nخط سوم درباره ما');
  });

  it('maps highlight names to section labels where supported', () => {
    const fixture = makeFixture();
    // fixture has highlights: [{ id: 'h1', title: 'خدمات' }, { id: 'h2', title: 'درباره ما' }]
    const config = crawlResultToSiteConfig(fixture);
    const servicesSection = config.sectionsOrder.find((s) => s.key === 'services');
    assert.equal(servicesSection?.label, 'خدمات');

    // Add portfolio/gallery highlight
    fixture.scraper.highlights.push({ id: 'h3', title: 'نمونه کار' });
    const configWithGallery = crawlResultToSiteConfig(fixture);
    const gallerySection = configWithGallery.sectionsOrder.find((s) => s.key === 'gallery');
    assert.equal(gallerySection?.label, 'نمونه کار');
  });

  it('ensures prices and addresses are null/empty and never invented', () => {
    const config = crawlResultToSiteConfig(makeFixture());
    for (const svc of config.business.services) {
      assert.equal(svc.price, null, 'Service price must be null (never invented)');
    }
  });

  it('marks config with isSample = false and sets createdAt/updatedAt', () => {
    const ts = '2026-11-25T12:00:00.000Z';
    const config = crawlResultToSiteConfig(makeFixture(), { fetchedAt: ts });
    assert.equal(config.isSample, false);
    assert.equal(config.createdAt, ts);
    assert.equal(config.updatedAt, ts);
  });

  it('leaves AI-generated fields empty (tagline, brandTone, design tokens)', () => {
    const config = crawlResultToSiteConfig(makeFixture());
    assert.equal(config.business.tagline, '');
    assert.equal(config.business.brandTone, '');
    assert.equal(config.design.tokens['--color-primary'], '');
    assert.equal(config.business.faqs.length, 0);
  });

  it('leaves addresses empty when parseInstagramBio finds none', () => {
    const config = crawlResultToSiteConfig(makeFixture());
    assert.deepEqual(config.business.addresses, []);
  });

  it('sets status = draft and isDemo-equivalent flags correctly', () => {
    const config = crawlResultToSiteConfig(makeFixture());
    assert.equal(config.publish.status, 'draft');
    assert.equal(config.studioMeta.aiEditsUsed, 0);
    assert.equal(config.studioMeta.showAppwebinoBadge, true);
  });

  it('produces a stable deterministic projectId for same handle', () => {
    const id1 = crawlResultToSiteConfig(makeFixture()).projectId;
    const id2 = crawlResultToSiteConfig(makeFixture()).projectId;
    assert.equal(id1, id2);
    assert.ok(id1.startsWith('crawl-test_brand-'));
  });

  it('zero CDN URLs anywhere in the serialized config', () => {
    const config = crawlResultToSiteConfig(makeFixture());
    const serialized = JSON.stringify(config);
    assert.ok(!serialized.includes('cdninstagram'), 'Zero cdninstagram.com URLs allowed in config');
    assert.ok(!serialized.includes('scontent-'), 'Zero Instagram CDN scontent- URLs allowed in config');
  });
});

describe('buildSiteConfigWithMeta', () => {
  it('isDemo is always false', () => {
    const result = buildSiteConfigWithMeta(makeFixture());
    assert.equal(result.isDemo, false);
  });

  it('summary counts match the fixture', () => {
    const result = buildSiteConfigWithMeta(makeFixture());
    assert.equal(result.summary.postCount, 12);
    assert.equal(result.summary.galleryCount, 12);
    assert.equal(result.summary.serviceCount, 12);
    assert.equal(result.summary.phonesFound, 1);
    assert.equal(result.summary.hasWhatsapp, true);
    assert.equal(result.summary.highlightCount, 2);
    assert.equal(result.summary.externalUrl, 'https://testbrand.ir');
  });

  it('sourceHandle matches the fixture handle', () => {
    const result = buildSiteConfigWithMeta(makeFixture());
    assert.equal(result.sourceHandle, 'test_brand');
  });

  it('fetchedAt option is forwarded to config and meta', () => {
    const ts = '2026-11-25T10:00:00.000Z';
    const result = buildSiteConfigWithMeta(makeFixture(), { fetchedAt: ts });
    assert.equal(result.fetchedAt, ts);
  });

  it('fixture with NO local paths yields empty services and gallery', () => {
    const fixture = makeFixture();
    // Simulate posts where localPath/publicUrl were not set (download failed)
    for (const post of fixture.scraper.posts) {
      (post as any).publicUrl = undefined;
      (post as any).localPath = undefined;
    }
    const config = crawlResultToSiteConfig(fixture);
    assert.equal(config.business.services.length, 0);
    assert.equal(config.business.gallery.length, 0);
  });
});
