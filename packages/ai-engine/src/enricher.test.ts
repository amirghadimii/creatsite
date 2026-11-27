import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  enrichSiteConfig,
  AiEnrichmentError,
  applyStudioSettings,
  StudioApplicationError,
  SiteConfigWithMeta,
} from './index.js';

// Sample fixture based on canonical appwebino 3.1 output
function getSampleConfig(): SiteConfigWithMeta {
  return {
    sourceHandle: 'appwebino',
    fetchedAt: '2026-11-25T13:04:08.119Z',
    isDemo: false,
    summary: {
      name: 'طراحی سایت و سئو |اپ وبینو (appwebino)',
      biography: 'اپ‌وبینو | طراحی سایت و سئو در تهران 🏢\nطراحی سایت شرکتی، فروشگاهی و اپلیکیشن\nسایتی که فروش و مشتری میاره، نه فقط ویترین',
      serviceCount: 3,
      galleryCount: 3,
      phonesFound: 0,
      hasWhatsapp: false,
      externalUrl: 'https://appwebino.ir',
      highlightCount: 1,
      postCount: 3,
    },
    config: {
      projectId: 'crawl-appwebino-test',
      tier: 'fast',
      business: {
        handle: 'appwebino',
        vertical: 'corporate',
        name: 'طراحی سایت و سئو |اپ وبینو (appwebino)',
        tagline: '',
        brandTone: '',
        logo: '/storage/sites/appwebino/assets/logo.webp',
        heroImage: '/storage/sites/appwebino/assets/hero.webp',
        phones: [],
        whatsapp: null,
        socials: {
          instagram: 'https://www.instagram.com/appwebino/',
          telegram: null,
        },
        addresses: [],
        services: [
          {
            id: 'svc-1',
            title: 'سلام، ما اپ‌وبینو هستیم',
            description: '',
            image: '/storage/sites/appwebino/assets/service-1.webp',
          },
          {
            id: 'svc-2',
            title: 'سایت فروشگاهیش آماده بود ولی فروش نداشت',
            description: '',
            image: '/storage/sites/appwebino/assets/service-2.webp',
          },
          {
            id: 'svc-3',
            title: 'پیجت ویترینه، نه مغازه',
            description: '',
            image: '/storage/sites/appwebino/assets/service-3.webp',
          },
        ],
        gallery: [
          '/storage/sites/appwebino/assets/service-1.webp',
          '/storage/sites/appwebino/assets/service-2.webp',
          '/storage/sites/appwebino/assets/service-3.webp',
        ],
        faqs: [],
      },
      design: {
        template: 'classic',
        paletteId: 'default',
        tokens: {
          '--color-primary': '',
          '--color-secondary': '',
          '--color-bg': '',
          '--color-surface': '',
          '--color-text': '',
        },
        customLayoutSpec: null,
      },
      sectionsOrder: [
        { key: 'hero', enabled: true },
        { key: 'services', enabled: true },
        { key: 'gallery', enabled: true },
        { key: 'steps', enabled: false },
        { key: 'testimonials', enabled: false },
        { key: 'faq', enabled: false },
        { key: 'booking', enabled: false },
        { key: 'contact', enabled: true },
      ],
      studioMeta: {
        aiEditsUsed: 0,
        aiEditsLimit: 3,
        showAppwebinoBadge: true,
      },
      publish: {
        mode: 'subdomain',
        subdomain: 'appwebino',
        customDomain: 'https://appwebino.ir',
        ownerPhone: null,
        consentAcceptedAt: null,
        status: 'draft',
      },
    },
  };
}

describe('AI Enrichment Tests (HTTP boundary mocked)', () => {
  it('should throw KEY_MISSING if GEMINI_API_KEY and GEMINI_PROXY_URL are absent', async () => {
    const originalKey = process.env.GEMINI_API_KEY;
    const originalProxy = process.env.GEMINI_PROXY_URL;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_PROXY_URL;

    try {
      const fixture = getSampleConfig();
      await assert.rejects(
        () => enrichSiteConfig(fixture, {}),
        (err: unknown) => {
          assert.ok(err instanceof AiEnrichmentError);
          assert.equal(err.code, 'KEY_MISSING');
          assert.ok(err.message.includes('KEY_MISSING'));
          return true;
        }
      );
    } finally {
      if (originalKey) process.env.GEMINI_API_KEY = originalKey;
      if (originalProxy) process.env.GEMINI_PROXY_URL = originalProxy;
    }
  });

  it('should throw API_ERROR when proxy returns non-OK response', async () => {
    const fixture = getSampleConfig();

    const mockFetch = (async () => {
      return new Response(JSON.stringify({ error: 'Upstream Gemini quota exceeded' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as unknown as typeof fetch;

    await assert.rejects(
      () =>
        enrichSiteConfig(fixture, {
          workerEndpoint: 'http://mock-proxy/api/generate',
          fetchFn: mockFetch,
        }),
      (err: unknown) => {
        assert.ok(err instanceof AiEnrichmentError);
        assert.equal(err.code, 'API_ERROR');
        assert.ok(err.message.includes('429'));
        return true;
      }
    );
  });

  it('should enrich SiteProjectConfig with mocked Gemini HTTP response', async () => {
    const fixture = getSampleConfig();

    const mockAiData = {
      tagline: 'طراحی حرفه‌ای وب‌سایت با تمرکز بر رشد فروش و بهینه‌سازی موتور جستجو',
      brandTone: 'تخصصی، مدرن و مشاوره‌محور',
      about: 'مجموعه اپ‌وبینو ارائه‌دهنده راهکارهای تخصصی طراحی سایت شرکتی و فروشگاهی با سئوی استاندارد در تهران.',
      serviceDescriptions: {
        'svc-1': 'معرفی جامع راهکارهای دیجیتال و استانداردهای طراحی وب‌سایت برای کسب‌وکارهای نوپا.',
        'svc-2': 'طراحی و بهینه‌سازی فروشگاه‌های آنلاین برای افزایش نرخ تبدیل و فروش موثر.',
        'svc-3': 'تبدیل پیج اینستاگرام به وب‌سایت پایدار با امکانات مدیریت فروش مستقل.',
      },
      faqs: [
        {
          question: 'طراحی سایت در اپ‌وبینو چقدر زمان می‌برد؟',
          answer: 'بسته به نوع و دامنه پروژه، زمان‌بندی دقیق در جلسه مشاوره اولیه تعیین می‌گردد.',
        },
        {
          question: 'آیا امکان اتصال سایت به اینستاگرام وجود دارد؟',
          answer: 'بله، تمامی محصولات و محتواها هماهنگ با هویت پیج طراحی و منتقل می‌شوند.',
        },
        {
          question: 'خدمات سئو شامل چه مواردی است؟',
          answer: 'سئوی تکنیکال، ساختار سرعت بهینه و رعایت استانداردهای گوگل در تمام سایت‌ها اعمال می‌شود.',
        },
      ],
    };

    const mockFetch = (async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(init?.body as string);
      assert.equal(body.action, 'enrich');
      assert.ok(body.prompt.includes('appwebino'));
      return new Response(
        JSON.stringify({
          success: true,
          action: 'enrich',
          data: mockAiData,
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }) as unknown as typeof fetch;

    const result = await enrichSiteConfig(fixture, {
      workerEndpoint: 'http://mock-proxy/api/generate',
      fetchFn: mockFetch,
    });

    assert.equal(result.tagline, mockAiData.tagline);
    assert.equal(result.brandTone, mockAiData.brandTone);
    assert.equal(result.descriptionsApplied, 3);
    assert.equal(result.faqCount, 3);
    assert.equal(result.enrichedConfig.business.tagline, mockAiData.tagline);
    assert.equal(result.enrichedConfig.business.brandTone, mockAiData.brandTone);
    assert.equal(result.enrichedConfig.business.services[0].description, mockAiData.serviceDescriptions['svc-1']);
    assert.equal(result.enrichedConfig.business.faqs.length, 3);
    // Invariants preserved:
    assert.equal(result.enrichedConfig.business.services[0].image, '/storage/sites/appwebino/assets/service-1.webp');
    assert.equal(result.enrichedConfig.business.name, fixture.config.business.name);
    assert.equal(result.enrichedConfig.projectId, fixture.config.projectId);
  });

  it('should reject AI output containing prohibited word تضمینی', async () => {
    const fixture = getSampleConfig();

    const mockAiDataWithForbiddenWord = {
      tagline: 'طراحی وب‌سایت تضمینی با افزایش فروش',
      brandTone: 'تخصصی',
      about: 'درباره ما',
      serviceDescriptions: { 'svc-1': 'خدمت عالی' },
      faqs: [{ question: 'سوال', answer: 'جواب' }],
    };

    const mockFetch = (async () => {
      return new Response(
        JSON.stringify({
          success: true,
          action: 'enrich',
          data: mockAiDataWithForbiddenWord,
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }) as unknown as typeof fetch;

    await assert.rejects(
      () =>
        enrichSiteConfig(fixture, {
          workerEndpoint: 'http://mock-proxy/api/generate',
          fetchFn: mockFetch,
        }),
      (err: unknown) => {
        assert.ok(err instanceof AiEnrichmentError);
        assert.equal(err.code, 'PARSE_ERROR');
        assert.ok(err.message.includes('تضمینی'));
        return true;
      }
    );
  });
});

describe('Studio Application Tests', () => {
  it('should apply valid templateId, paletteId, and section toggles', () => {
    const fixture = getSampleConfig();
    const updated = applyStudioSettings(fixture.config, {
      templateId: 'modern',
      paletteId: 'wine-gold',
      sections: {
        faq: true,
        booking: true,
        contact: false,
      },
    });

    assert.equal(updated.design.template, 'modern');
    assert.equal(updated.design.paletteId, 'wine-gold');
    assert.equal(updated.design.tokens['--color-primary'], '#720938');

    const faqSection = updated.sectionsOrder.find((s) => s.key === 'faq');
    const bookingSection = updated.sectionsOrder.find((s) => s.key === 'booking');
    const contactSection = updated.sectionsOrder.find((s) => s.key === 'contact');
    assert.equal(faqSection?.enabled, true);
    assert.equal(bookingSection?.enabled, true);
    assert.equal(contactSection?.enabled, false);

    // Initial config was not mutated
    assert.equal(fixture.config.design.template, 'classic');
    assert.equal(fixture.config.design.paletteId, 'default');
  });

  it('should throw typed error for invalid templateId', () => {
    const fixture = getSampleConfig();
    assert.throws(
      () =>
        applyStudioSettings(fixture.config, {
          templateId: 'non-existent-template' as any,
        }),
      (err: unknown) => {
        assert.ok(err instanceof StudioApplicationError);
        assert.equal(err.code, 'INVALID_TEMPLATE_ID');
        return true;
      }
    );
  });

  it('should throw typed error for invalid paletteId', () => {
    const fixture = getSampleConfig();
    assert.throws(
      () =>
        applyStudioSettings(fixture.config, {
          paletteId: 'rainbow-neon-999',
        }),
      (err: unknown) => {
        assert.ok(err instanceof StudioApplicationError);
        assert.equal(err.code, 'INVALID_PALETTE_ID');
        return true;
      }
    );
  });

  it('should throw typed error for invalid section key', () => {
    const fixture = getSampleConfig();
    assert.throws(
      () =>
        applyStudioSettings(fixture.config, {
          sections: {
            'not-a-section': true,
          },
        }),
      (err: unknown) => {
        assert.ok(err instanceof StudioApplicationError);
        assert.equal(err.code, 'INVALID_SECTION_KEY');
        return true;
      }
    );
  });
});
