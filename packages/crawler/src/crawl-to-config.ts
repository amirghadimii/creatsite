/**
 * crawl-to-config.ts
 *
 * Maps the raw output of InstagramCrawlPipeline (PipelineExecutionResult) to the
 * canonical SiteProjectConfig schema defined in @instasite/shared.
 *
 * Rules:
 *  - Every image reference MUST be a local `/storage/sites/{handle}/assets/...` publicUrl — never a cdninstagram.com URL.
 *  - Fields the crawl does not provide (phone, address, prices, design tokens) are
 *    left empty / null — no values are invented.
 *  - The config is marked with source handle + fetchedAt timestamp and demo flag OFF.
 *  - AI generation (ai-engine) is NOT part of this path (see Task 3.2).
 */

import crypto from 'node:crypto';
import type { SiteProjectConfig, BusinessVertical, GenerationTier } from '@instasite/shared';
import type { PipelineExecutionResult } from './pipeline.js';
import type { ScrapedHighlight } from './layers/session-scraper.js';

/** Maximum characters to keep from a caption's first non-empty line as a service title. */
const CAPTION_TITLE_MAX_LENGTH = 60;

/**
 * Maps scraped Instagram highlights to section labels where appropriate.
 * E.g., a highlight named 'نمونه کار' or 'گالری' labels the 'gallery' section;
 * 'خدمات' or 'منو' labels the 'services' section; 'تماس' labels 'contact', etc.
 */
export function mapHighlightsToSectionLabels(
  highlights: ScrapedHighlight[] = []
): Partial<Record<SiteProjectConfig['sectionsOrder'][number]['key'], string>> {
  const mapping: Partial<Record<SiteProjectConfig['sectionsOrder'][number]['key'], string>> = {};

  const patterns: Array<{
    key: SiteProjectConfig['sectionsOrder'][number]['key'];
    regex: RegExp;
  }> = [
    { key: 'services', regex: /خدمات|سرویس|محصول|منو|تعرفه|پلن|packages|services|menu/i },
    { key: 'gallery', regex: /نمونه\s*کار|پروژه|گالری|portfolio|projects|gallery|رضایت/i },
    { key: 'contact', regex: /تماس|ارتباط|آدرس|ادرس|لوکیشن|contact|location/i },
    { key: 'faq', regex: /سوال|پرسش|faq|questions/i },
    { key: 'testimonials', regex: /نظرات|مشتریان|feedback|reviews/i },
    { key: 'booking', regex: /رزرو|نوبت|booking|appointment/i },
    { key: 'steps', regex: /مراحل|راهنما|how-it-works|steps/i },
  ];

  for (const h of highlights) {
    const title = h.title?.trim();
    if (!title) continue;

    for (const { key, regex } of patterns) {
      if (!mapping[key] && regex.test(title)) {
        mapping[key] = title;
        break;
      }
    }
  }

  return mapping;
}

/** Builds sections order with labels mapped from highlights where available. */
export function buildSectionsOrder(
  highlights: ScrapedHighlight[] = []
): SiteProjectConfig['sectionsOrder'] {
  const labels = mapHighlightsToSectionLabels(highlights);
  return [
    { key: 'hero', enabled: true, ...(labels.hero ? { label: labels.hero } : {}) },
    { key: 'services', enabled: true, ...(labels.services ? { label: labels.services } : {}) },
    { key: 'gallery', enabled: true, ...(labels.gallery ? { label: labels.gallery } : {}) },
    { key: 'steps', enabled: false, ...(labels.steps ? { label: labels.steps } : {}) },
    { key: 'testimonials', enabled: false, ...(labels.testimonials ? { label: labels.testimonials } : {}) },
    { key: 'faq', enabled: false, ...(labels.faq ? { label: labels.faq } : {}) },
    { key: 'booking', enabled: false, ...(labels.booking ? { label: labels.booking } : {}) },
    { key: 'contact', enabled: true, ...(labels.contact ? { label: labels.contact } : {}) },
  ];
}

/**
 * Returns the first non-empty, non-hashtag line from a caption, truncated to
 * CAPTION_TITLE_MAX_LENGTH.  Returns an empty string if no usable line exists.
 */
function captionToTitle(caption: string): string {
  if (!caption) return '';
  const lines = caption.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    // Skip emoji-only lines, pure-hashtag lines, and empty lines
    if (!trimmed) continue;
    if (/^[#@]/.test(trimmed)) continue;
    // Truncate at word boundary
    if (trimmed.length <= CAPTION_TITLE_MAX_LENGTH) return trimmed;
    const cut = trimmed.slice(0, CAPTION_TITLE_MAX_LENGTH);
    const lastSpace = cut.lastIndexOf(' ');
    return (lastSpace > 20 ? cut.slice(0, lastSpace) : cut) + '…';
  }
  return '';
}

/**
 * Checks whether the given URL is a local storage path (starts with /storage/)
 * rather than an external CDN URL.  Only local paths may appear in the config.
 */
function isLocalPath(url: string | undefined): url is string {
  return typeof url === 'string' && url.startsWith('/storage/');
}

export interface CrawlToConfigOptions {
  /** Override the inferred vertical (defaults to 'corporate' as a neutral fallback). */
  vertical?: BusinessVertical;
  /** Override the generation tier (defaults to 'fast'). */
  tier?: GenerationTier;
  /** ISO timestamp for when the crawl was fetched (defaults to now). */
  fetchedAt?: string;
}

/**
 * Maps a PipelineExecutionResult to a SiteProjectConfig.
 *
 * This is a pure, deterministic function — given the same crawl result it always
 * produces the same config.  It does NOT call any external service or AI model.
 */
export function crawlResultToSiteConfig(
  result: PipelineExecutionResult,
  options: CrawlToConfigOptions = {}
): SiteProjectConfig {
  const { handle } = result;
  const vertical: BusinessVertical = options.vertical ?? 'corporate';
  const tier: GenerationTier = options.tier ?? 'fast';
  const fetchedAt = options.fetchedAt ?? new Date().toISOString();

  // ── projectId: deterministic from handle so re-runs produce the same ID ──
  const projectId = `crawl-${handle}-${crypto
    .createHash('sha1')
    .update(handle)
    .digest('hex')
    .slice(0, 8)}`;

  // ── Identity images — only local WebP paths allowed ──
  const logoPublicUrl = isLocalPath(result.assets.logo.publicUrl)
    ? result.assets.logo.publicUrl
    : '';

  const heroPublicUrl = isLocalPath(result.assets.hero.publicUrl)
    ? result.assets.hero.publicUrl
    : logoPublicUrl; // graceful fallback: use logo if hero is missing

  // ── Posts with verified local paths ──
  const localPosts = result.scraper.posts.filter(
    (p) => isLocalPath(p.publicUrl) && p.publicUrl !== undefined
  );

  // ── Services: ALL posts with local images (up to 12 from the crawl).
  //    Per task spec: posts → gallery items AND service/catalog items;
  //    item count must match the crawl.  AI (Task 3.2) will refine titles/descriptions. ──
  const services: SiteProjectConfig['business']['services'] = localPosts
    .map((post, i) => ({
      id: `svc-${post.shortcode || post.id}`,
      title: captionToTitle(post.caption) || `آیتم ${i + 1}`,
      description: '', // Task 3.2 (AI engine) will populate this
      image: post.publicUrl as string,
      price: null,
    }));

  // ── Gallery: public URLs of all posts with local images ──
  const gallery: string[] = localPosts.map((p) => p.publicUrl as string);

  // ── Subdomain: derived from handle ──
  const encodedHandle = handle.replace(/\./g, '-d').replace(/_/g, '-u').toLowerCase();
  const subdomain = encodedHandle.startsWith('-') ? `ig${encodedHandle}` : encodedHandle;

  // ── Contact: externalUrl from probe, nothing invented ──
  const externalUrl = result.probe.externalUrl ?? null;

  const config: SiteProjectConfig = {
    projectId,
    tier,
    createdAt: fetchedAt,
    updatedAt: fetchedAt,
    isSample: false,

    business: {
      handle,
      vertical,
      name: result.probe.fullName,
      tagline: '',           // Task 3.2: AI will generate
      about: result.cleanedBio,
      brandTone: '',         // Task 3.2: AI will generate
      logo: logoPublicUrl,
      heroImage: heroPublicUrl,
      phones: result.phones,          // extracted by parseInstagramBio, may be []
      whatsapp: result.whatsapp,      // extracted by parseInstagramBio, may be null
      socials: {
        instagram: `https://www.instagram.com/${handle}/`,
        telegram: null,
      },
      addresses: result.addresses,    // extracted by parseInstagramBio, may be []
      services,
      gallery,
      faqs: [],                       // Task 3.2: AI will populate
    },

    design: {
      template: 'classic',
      paletteId: 'default',
      tokens: {
        '--color-primary':   '',
        '--color-secondary': '',
        '--color-bg':        '',
        '--color-surface':   '',
        '--color-text':      '',
      },
      customLayoutSpec: null,
    },

    sectionsOrder: buildSectionsOrder(result.scraper?.highlights ?? []),

    studioMeta: {
      aiEditsUsed:        0,
      aiEditsLimit:       3,
      showAppwebinoBadge: true,
    },

    publish: {
      mode:               'subdomain',
      subdomain,
      customDomain:       externalUrl,
      ownerPhone:         null,
      consentAcceptedAt:  null,
      status:             'draft',
    },
  };

  return config;
}

/**
 * Augmented result that pairs the canonical config with provenance metadata.
 * Stored alongside crawl-cache.json as site-config.json.
 */
export interface SiteConfigWithMeta {
  /** The canonical config ready for the AI engine (Task 3.2) or direct rendering. */
  config: SiteProjectConfig;
  /** Provenance: source Instagram handle. */
  sourceHandle: string;
  /** Provenance: ISO timestamp of the crawl fetch. */
  fetchedAt: string;
  /** Always false — this is real crawl output, never sample/demo data. */
  isDemo: false;
  /** Short summary for quick inspection without parsing the full config. */
  summary: {
    name: string;
    biography: string;
    about?: string;
    serviceCount: number;
    galleryCount: number;
    phonesFound: number;
    hasWhatsapp: boolean;
    externalUrl: string | null;
    highlightCount: number;
    postCount: number;
  };
}

/**
 * Wraps crawlResultToSiteConfig with provenance metadata and a human-readable summary.
 */
export function buildSiteConfigWithMeta(
  result: PipelineExecutionResult,
  options: CrawlToConfigOptions = {}
): SiteConfigWithMeta {
  const fetchedAt = options.fetchedAt ?? result.cache?.fetchedAt ?? new Date().toISOString();
  const config = crawlResultToSiteConfig(result, { ...options, fetchedAt });

  return {
    config,
    sourceHandle: result.handle,
    fetchedAt,
    isDemo: false,
    summary: {
      name:           result.probe.fullName,
      biography:      result.cleanedBio,
      about:          result.cleanedBio,
      serviceCount:   config.business.services.length,
      galleryCount:   config.business.gallery.length,
      phonesFound:    result.phones.length,
      hasWhatsapp:    result.whatsapp !== null,
      externalUrl:    result.probe.externalUrl ?? null,
      highlightCount: result.scraper.highlights.length,
      postCount:      result.scraper.posts.length,
    },
  };
}
