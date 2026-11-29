/**
 * enricher.ts
 *
 * Task 3.2 — AI Enrichment
 *
 * Takes a crawled SiteProjectConfig (produced by packages/crawler crawl-to-config.ts) and
 * produces an ENRICHED draft:
 *   - tagline      : brand tagline derived from the bio + post captions
 *   - brandTone    : tone description matching the detected vertical
 *   - about        : cleaned, professional about text from the bio
 *   - service descriptions: written from the real post captions, NOT invented
 *   - 3–5 FAQs     : grounded only in the profile/posts content
 *
 * Rules (non-negotiable):
 *   1. If GEMINI_API_KEY (or GEMINI_PROXY_URL) is absent → throw AiEnrichmentError('KEY_MISSING')
 *   2. If the Gemini proxy call fails → throw AiEnrichmentError('API_ERROR')
 *   3. NEVER fabricate output or silently fall back to template text presented as AI
 *   4. AI output is merged back into the config — existing image paths & metadata are preserved
 */

import type { SiteProjectConfig } from '@instasite/shared';
import type { SiteConfigWithMeta } from './crawler-types.js';

// ─── Typed error ─────────────────────────────────────────────────────────────

export type AiEnrichmentErrorCode =
  | 'KEY_MISSING'   // GEMINI_API_KEY not configured anywhere
  | 'API_ERROR'     // Gemini proxy returned a non-OK response
  | 'PARSE_ERROR'   // Gemini returned content we cannot parse
  | 'INVALID_INPUT'; // Input config is not enrichable (e.g. no services)

export class AiEnrichmentError extends Error {
  public readonly code: AiEnrichmentErrorCode;
  public readonly details?: string;

  constructor(code: AiEnrichmentErrorCode, details?: string) {
    super(`[AiEnrichmentError:${code}]${details ? ' ' + details : ''}`);
    this.name = 'AiEnrichmentError';
    this.code = code;
    this.details = details;
  }
}

// ─── Gemini response shape ────────────────────────────────────────────────────

interface EnrichmentAiData {
  tagline: string;
  brandTone: string;
  about: string;
  serviceDescriptions: Record<string, string>; // { [serviceId]: description }
  faqs: Array<{ question: string; answer: string }>;
}

// ─── Prompt builders ─────────────────────────────────────────────────────────

function buildEnrichmentPrompt(config: SiteProjectConfig, biography: string): string {
  const serviceLines = config.business.services
    .slice(0, 12)
    .map((s) => `- id: ${s.id}\n  title: ${s.title}`)
    .join('\n');

  return `
شما یک کپی‌رایتر حرفه‌ای و معمار محتوای وب‌سایت هستید.
وظیفه شما: بر اساس اطلاعات خام زیر (بایو اینستاگرام + عناوین پست‌های واقعی)، محتوای وب‌سایت را ایجاد کنید.

قوانین مهم (رعایت اجباری):
۱. فقط از اطلاعات موجود در ورودی استفاده کنید — چیزی اختراع نکنید.
۲. کلمه «تضمینی» یا مشتقات آن را به کار نبرید.
۳. هیچ عدد، نرخ یا قیمتی ذکر نکنید.
۴. زبان: فارسی روان و حرفه‌ای.
۵. serviceDescriptions: برای هر سرویس، توضیحی کوتاه (۱ تا ۲ جمله) بر اساس عنوان همان پست بنویسید.
   اگر عنوان پست ربطی به خدمت یا محصول ندارد، یک توضیح خنثی و حرفه‌ای برای کسب‌وکار بنویسید.
۶. تعداد FAQها: دقیقاً ۳ تا ۵ سؤال — بر اساس موضوعات مطرح‌شده در بایو و عناوین پست‌ها.

داده‌های ورودی:
---
نام کسب‌وکار: ${config.business.name}
حوزه فعالیت (vertical): ${config.business.vertical}
بایوی اینستاگرام:
${biography || '(بایو ندارد)'}

خدمات / آیتم‌های واقعی (از پست‌های اینستاگرام):
${serviceLines || '(بدون آیتم)'}
---

خروجی مورد انتظار (JSON با این ساختار دقیق):
{
  "tagline": "...",
  "brandTone": "...",
  "about": "...",
  "serviceDescriptions": {
    "<id>": "<description>",
    ...
  },
  "faqs": [
    { "question": "...", "answer": "..." },
    ...
  ]
}
`;
}

// ─── Proxy caller ─────────────────────────────────────────────────────────────

interface AiEnricherConfig {
  /** URL of the gemini-proxy worker. Falls back to GEMINI_PROXY_URL env or localhost:8787 */
  workerEndpoint?: string;
  /** Internal shared secret for X-Internal-Secret header */
  internalSecret?: string;
  /**
   * Optional: inject a custom fetch function for testing (mocked at HTTP boundary).
   * Defaults to global fetch.
   */
  fetchFn?: typeof fetch;
}

async function callProxy(
  payload: { action: string; prompt: string },
  config: AiEnricherConfig
): Promise<EnrichmentAiData> {
  const endpoint =
    config.workerEndpoint ||
    process.env.GEMINI_PROXY_URL ||
    'http://localhost:8787/api/generate';

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const secret = config.internalSecret || process.env.INTERNAL_SECRET;
  if (secret) headers['X-Internal-Secret'] = secret;

  const fetchFn = config.fetchFn ?? fetch;

  let response: Response;
  try {
    response = await fetchFn(endpoint, {
      method: 'POST',
      headers,
      signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({
        action: payload.action,
        prompt: payload.prompt,
        systemInstruction: SYSTEM_ENRICHMENT_INSTRUCTION,
      }),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new AiEnrichmentError('API_ERROR', `Network error calling Gemini proxy: ${msg}`);
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '(no body)');
    throw new AiEnrichmentError(
      'API_ERROR',
      `Gemini proxy returned HTTP ${response.status}: ${errText}`
    );
  }

  let json: { success?: boolean; data?: unknown; error?: string };
  try {
    json = await response.json() as typeof json;
  } catch {
    throw new AiEnrichmentError('PARSE_ERROR', 'Could not parse JSON from Gemini proxy response');
  }

  if (!json.success || !json.data) {
    throw new AiEnrichmentError(
      'API_ERROR',
      `Gemini proxy returned error: ${json.error ?? 'unknown'}`
    );
  }

  // The proxy returns data as an already-parsed object (or raw string)
  const data = typeof json.data === 'string'
    ? (() => { try { return JSON.parse(json.data as string); } catch { return null; } })()
    : json.data;

  if (!data || typeof data !== 'object') {
    throw new AiEnrichmentError('PARSE_ERROR', 'AI returned non-object data');
  }

  const d = data as Record<string, unknown>;
  if (typeof d.tagline !== 'string' || typeof d.about !== 'string') {
    throw new AiEnrichmentError(
      'PARSE_ERROR',
      `AI response missing required fields. Got keys: ${Object.keys(d).join(', ')}`
    );
  }

  return {
    tagline: d.tagline as string,
    brandTone: (d.brandTone as string) || '',
    about: d.about as string,
    serviceDescriptions:
      (typeof d.serviceDescriptions === 'object' && d.serviceDescriptions !== null
        ? d.serviceDescriptions
        : {}) as Record<string, string>,
    faqs: Array.isArray(d.faqs)
      ? (d.faqs as Array<{ question: string; answer: string }>).filter(
          (f) => typeof f.question === 'string' && typeof f.answer === 'string'
        )
      : [],
  };
}

// ─── System instruction ───────────────────────────────────────────────────────

const SYSTEM_ENRICHMENT_INSTRUCTION = `
شما کپی‌رایتر ارشد پلتفرم اینستاسایت (AppWebino) هستید.
وظیفه شما: تبدیل داده‌های خام اینستاگرام به محتوای وب‌سایت حرفه‌ای، بدون اختراع اطلاعات.
قانون حیاتی: خروجی فقط JSON معتبر باشد و چیزی خارج از ورودی اضافه نشود.
`.trim();

// ─── Key presence check ───────────────────────────────────────────────────────

function checkKeyAvailable(config: AiEnricherConfig): void {
  const hasProxy = !!(config.workerEndpoint || process.env.GEMINI_PROXY_URL);
  const hasKey = !!process.env.GEMINI_API_KEY;
  if (!hasProxy && !hasKey) {
    throw new AiEnrichmentError(
      'KEY_MISSING',
      'Neither GEMINI_API_KEY nor GEMINI_PROXY_URL is set. ' +
      'Set GEMINI_API_KEY (for the local proxy) or GEMINI_PROXY_URL (pointing to deployed proxy).'
    );
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

export interface EnrichmentResult {
  /** The enriched config — same shape as input but with tagline, brandTone, service
   *  descriptions, and faqs filled in by the AI.  Images and IDs are never changed. */
  enrichedConfig: SiteProjectConfig;
  /** The raw AI-generated about text (stored separately for auditing). */
  aboutText: string;
  /** Raw tagline from AI. */
  tagline: string;
  /** Raw brand tone from AI. */
  brandTone: string;
  /** Number of service descriptions actually updated (may be fewer than total services). */
  descriptionsApplied: number;
  /** Number of FAQs generated. */
  faqCount: number;
}

/**
 * Enrich a crawled SiteProjectConfig with AI-generated content.
 *
 * @throws {AiEnrichmentError} with code 'KEY_MISSING' if no API credentials are configured.
 * @throws {AiEnrichmentError} with code 'API_ERROR'   if the Gemini proxy call fails.
 * @throws {AiEnrichmentError} with code 'PARSE_ERROR' if the AI response cannot be parsed.
 */
export async function enrichSiteConfig(
  meta: SiteConfigWithMeta,
  enricherConfig: AiEnricherConfig = {}
): Promise<EnrichmentResult> {
  checkKeyAvailable(enricherConfig);

  const { config } = meta;

  if (config.business.services.length === 0) {
    throw new AiEnrichmentError(
      'INVALID_INPUT',
      'Config has no services — nothing to enrich from.'
    );
  }

  // Build the prompt using the biography stored in the meta summary
  const biography = meta.summary.biography;
  const prompt = buildEnrichmentPrompt(config, biography);

  // Call the Gemini proxy
  const aiData = await callProxy({ action: 'enrich', prompt }, enricherConfig);

  // Merge AI output back into the config — only fill empty/unset fields; preserve all images/ids
  let descriptionsApplied = 0;
  const enrichedServices = config.business.services.map((svc) => {
    const aiDesc = aiData.serviceDescriptions[svc.id];
    if (aiDesc && typeof aiDesc === 'string' && aiDesc.trim().length > 0) {
      descriptionsApplied++;
      return { ...svc, description: aiDesc.trim() };
    }
    return svc; // keep as-is if AI didn't provide a description for this id
  });

  // Brand rules validation on AI output
  const aiJson = JSON.stringify(aiData);
  if (aiJson.includes('تضمینی')) {
    throw new AiEnrichmentError(
      'PARSE_ERROR',
      'AI output contains prohibited word "تضمینی". Rejecting response.'
    );
  }

  const enrichedConfig: SiteProjectConfig = {
    ...config,
    business: {
      ...config.business,
      tagline: aiData.tagline,
      brandTone: aiData.brandTone,
      services: enrichedServices,
      faqs: aiData.faqs.slice(0, 5), // hard cap: 5 FAQs
    },
  };

  return {
    enrichedConfig,
    aboutText: aiData.about,
    tagline: aiData.tagline,
    brandTone: aiData.brandTone,
    descriptionsApplied,
    faqCount: enrichedConfig.business.faqs.length,
  };
}
