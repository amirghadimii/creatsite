import {
  SiteProjectConfig,
  SiteProjectConfigSchema,
  BusinessVertical,
  GenerationTier,
} from '@instasite/shared';
import { PRESET_PALETTES } from '@instasite/design-system';
import { getVerticalPreset } from './template-catalog.js';
import {
  SYSTEM_COPYWRITING_INSTRUCTION,
  buildFastGenerationPrompt,
  buildCustomGenerationPrompt,
  buildEditStylePrompt,
  buildEditStructurePrompt,
} from './prompts.js';

export interface AiClientConfig {
  workerEndpoint?: string;
  internalSecret?: string;
  isMockMode?: boolean;
}

export class InstasiteAiClient {
  private workerEndpoint: string;
  private internalSecret?: string;
  private isMockMode: boolean;

  constructor(config: AiClientConfig = {}) {
    this.workerEndpoint = config.workerEndpoint || process.env.GEMINI_PROXY_URL || 'http://localhost:8787/api/generate';
    this.internalSecret = config.internalSecret || process.env.INTERNAL_SECRET;
    this.isMockMode = config.isMockMode ?? (!process.env.GEMINI_PROXY_URL && !process.env.GEMINI_API_KEY);
  }

  /**
   * ساخت فوری سایت با مدل gemini-3.8-flash و thinkingLevel: LOW
   */
  async generateFastSite(params: {
    projectId: string;
    handle: string;
    vertical: BusinessVertical;
    bioText: string;
    captions?: string[];
    detectedName?: string;
    detectedPhones?: string[];
    detectedAddresses?: Array<{ branch: string; text: string }>;
    detectedWhatsapp?: string | null;
    localLogo?: string;
    localHero?: string;
    localGallery?: string[];
  }): Promise<SiteProjectConfig> {
    const preset = getVerticalPreset(params.vertical);
    const palette = PRESET_PALETTES[preset.defaultPaletteId] || PRESET_PALETTES['wine-gold'];

    if (this.isMockMode) {
      return this.buildFallbackSiteConfig({
        ...params,
        tier: 'fast',
        template: preset.defaultTemplate,
        paletteId: preset.defaultPaletteId,
        brandTone: preset.defaultTone,
      });
    }

    const prompt = buildFastGenerationPrompt({
      handle: params.handle,
      vertical: params.vertical,
      bioText: params.bioText,
      captions: params.captions || [],
      detectedName: params.detectedName,
      detectedPhones: params.detectedPhones || [],
      detectedAddresses: params.detectedAddresses || [],
      detectedWhatsapp: params.detectedWhatsapp || null,
    });

    const result = await this.callProxy({
      action: 'fast',
      prompt,
      systemInstruction: SYSTEM_COPYWRITING_INSTRUCTION,
    });

    return this.mergeAiOutputToConfig({
      projectId: params.projectId,
      handle: params.handle,
      vertical: params.vertical,
      tier: 'fast',
      localLogo: params.localLogo,
      localHero: params.localHero,
      localGallery: params.localGallery,
      phones: params.detectedPhones,
      addresses: params.detectedAddresses,
      whatsapp: params.detectedWhatsapp,
      aiData: result.data,
      fallbackPreset: preset,
    });
  }

  /**
   * ساخت نسخه سفارشی و پیشرفته با thinkingLevel: HIGH
   */
  async generateCustomSite(params: {
    projectId: string;
    handle: string;
    vertical: BusinessVertical;
    bioText: string;
    brandIdentityNotes?: string;
    localLogo?: string;
    localHero?: string;
    localGallery?: string[];
  }): Promise<SiteProjectConfig> {
    const preset = getVerticalPreset(params.vertical);

    if (this.isMockMode) {
      return this.buildFallbackSiteConfig({
        ...params,
        tier: 'custom',
        template: 'custom',
        paletteId: preset.defaultPaletteId,
        brandTone: 'طراحی اختصاصی برند پریمیوم',
        customLayoutSpec: {
          heroVariant: 'split-arch',
          servicesVariant: 'bento-grid',
          galleryVariant: 'masonry',
          customCssRules: '.instasite-root { --custom-accent: #C9A84E; }',
        },
      });
    }

    const prompt = buildCustomGenerationPrompt({
      handle: params.handle,
      vertical: params.vertical,
      bioText: params.bioText,
      brandIdentityNotes: params.brandIdentityNotes,
    });

    const result = await this.callProxy({
      action: 'custom',
      prompt,
      systemInstruction: SYSTEM_COPYWRITING_INSTRUCTION,
    });

    return this.mergeAiOutputToConfig({
      projectId: params.projectId,
      handle: params.handle,
      vertical: params.vertical,
      tier: 'custom',
      localLogo: params.localLogo,
      localHero: params.localHero,
      localGallery: params.localGallery,
      aiData: result.data,
      fallbackPreset: preset,
    });
  }

  /**
   * ویرایش استایل با دستور کاربر (thinkingLevel: LOW)
   */
  async editStyle(currentConfig: SiteProjectConfig, instruction: string): Promise<SiteProjectConfig> {
    if (this.isMockMode) {
      // Mock switch palette
      const palettes = Object.keys(PRESET_PALETTES);
      const nextPaletteId = palettes.find((p) => p !== currentConfig.design.paletteId) || 'wine-gold';
      const palette = PRESET_PALETTES[nextPaletteId];
      return {
        ...currentConfig,
        design: {
          ...currentConfig.design,
          paletteId: nextPaletteId,
          tokens: { ...palette.tokens },
        },
        studioMeta: {
          ...currentConfig.studioMeta,
          aiEditsUsed: currentConfig.studioMeta.aiEditsUsed + 1,
        },
      };
    }

    const prompt = buildEditStylePrompt({ currentConfig, userInstruction: instruction });
    const result = await this.callProxy({
      action: 'edit-style',
      prompt,
      systemInstruction: SYSTEM_COPYWRITING_INSTRUCTION,
    });

    return {
      ...currentConfig,
      design: {
        ...currentConfig.design,
        paletteId: result.data?.paletteId || currentConfig.design.paletteId,
        tokens: result.data?.tokens || currentConfig.design.tokens,
      },
      studioMeta: {
        ...currentConfig.studioMeta,
        aiEditsUsed: currentConfig.studioMeta.aiEditsUsed + 1,
      },
    };
  }

  /**
   * ویرایش ساختار و متن‌ها با دستور کاربر (thinkingLevel: MEDIUM)
   */
  async editStructure(currentConfig: SiteProjectConfig, instruction: string): Promise<SiteProjectConfig> {
    if (this.isMockMode) {
      const updatedServices = [
        ...currentConfig.business.services,
        {
          id: `srv-${Date.now()}`,
          title: 'خدمت اختصاصی جدید',
          description: 'خدمات ویژه هماهنگ‌شده با درخواست اختصاصی شما.',
          image: currentConfig.business.heroImage,
        },
      ];
      return {
        ...currentConfig,
        business: {
          ...currentConfig.business,
          services: updatedServices,
        },
        studioMeta: {
          ...currentConfig.studioMeta,
          aiEditsUsed: currentConfig.studioMeta.aiEditsUsed + 1,
        },
      };
    }

    const prompt = buildEditStructurePrompt({ currentConfig, userInstruction: instruction });
    const result = await this.callProxy({
      action: 'edit-structure',
      prompt,
      systemInstruction: SYSTEM_COPYWRITING_INSTRUCTION,
    });

    return {
      ...currentConfig,
      business: {
        ...currentConfig.business,
        name: result.data?.name || currentConfig.business.name,
        tagline: result.data?.tagline || currentConfig.business.tagline,
        services: result.data?.services || currentConfig.business.services,
        faqs: result.data?.faqs || currentConfig.business.faqs,
      },
      studioMeta: {
        ...currentConfig.studioMeta,
        aiEditsUsed: currentConfig.studioMeta.aiEditsUsed + 1,
      },
    };
  }

  private async callProxy(payload: {
    action: 'fast' | 'custom' | 'edit-style' | 'edit-structure';
    prompt: string;
    systemInstruction?: string;
  }) {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (this.internalSecret) {
      headers['X-Internal-Secret'] = this.internalSecret;
    }

    const response = await fetch(this.workerEndpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Gemini Proxy Error (${response.status}): ${err}`);
    }

    const json = await response.json();
    return json;
  }

  private mergeAiOutputToConfig(params: {
    projectId: string;
    handle: string;
    vertical: BusinessVertical;
    tier: GenerationTier;
    localLogo?: string;
    localHero?: string;
    localGallery?: string[];
    phones?: string[];
    addresses?: Array<{ branch: string; text: string }>;
    whatsapp?: string | null;
    aiData?: any;
    fallbackPreset: any;
  }): SiteProjectConfig {
    const { aiData, fallbackPreset } = params;
    const paletteId = aiData?.paletteId || fallbackPreset.defaultPaletteId;
    const palette = PRESET_PALETTES[paletteId] || PRESET_PALETTES['wine-gold'];

    const config: SiteProjectConfig = {
      projectId: params.projectId,
      tier: params.tier,
      business: {
        handle: params.handle,
        vertical: params.vertical,
        name: aiData?.name || `مجموعه ${params.handle}`,
        tagline: aiData?.tagline || 'ارائه باکیفیت‌ترین خدمات متناسب با استانداردهای روز',
        brandTone: aiData?.brandTone || fallbackPreset.defaultTone,
        logo: params.localLogo || `/storage/sites/${params.handle}/assets/logo.webp`,
        heroImage: params.localHero || `/storage/sites/${params.handle}/assets/hero.webp`,
        phones: params.phones || [],
        whatsapp: params.whatsapp || null,
        socials: {
          instagram: params.handle,
          telegram: null,
        },
        addresses: params.addresses || [],
        services: (aiData?.services || fallbackPreset.defaultServices).map((s: any, idx: number) => ({
          id: s.id || `srv-${idx + 1}`,
          title: s.title,
          description: s.description,
          image: s.image || params.localHero || `/storage/sites/${params.handle}/assets/hero.webp`,
        })),
        gallery: params.localGallery || [
          `/storage/sites/${params.handle}/assets/hero.webp`,
          `/storage/sites/${params.handle}/assets/logo.webp`,
        ],
        faqs: aiData?.faqs || fallbackPreset.defaultFaqs,
      },
      design: {
        template: aiData?.template || fallbackPreset.defaultTemplate,
        paletteId,
        tokens: { ...palette.tokens },
        customLayoutSpec: aiData?.customLayoutSpec || null,
      },
      sectionsOrder: [
        { key: 'hero', enabled: true },
        { key: 'services', enabled: true },
        { key: 'gallery', enabled: true },
        { key: 'steps', enabled: true },
        { key: 'testimonials', enabled: true },
        { key: 'faq', enabled: true },
        { key: 'booking', enabled: true },
        { key: 'contact', enabled: true },
      ],
      studioMeta: {
        aiEditsUsed: 0,
        aiEditsLimit: 3,
        showAppwebinoBadge: true,
      },
      publish: {
        mode: 'subdomain',
        subdomain: params.handle.replace(/[^a-zA-Z0-9]/g, '').toLowerCase(),
        customDomain: null,
        ownerPhone: params.phones?.[0] || null,
        consentAcceptedAt: null,
        status: 'draft',
      },
    };

    // Validate with Zod
    return SiteProjectConfigSchema.parse(config);
  }

  private buildFallbackSiteConfig(params: any): SiteProjectConfig {
    const preset = getVerticalPreset(params.vertical);
    const palette = PRESET_PALETTES[params.paletteId] || PRESET_PALETTES['wine-gold'];

    const config: SiteProjectConfig = {
      projectId: params.projectId,
      tier: params.tier || 'fast',
      business: {
        handle: params.handle,
        vertical: params.vertical,
        name: params.detectedName || `مجموعه تخصصی ${params.handle}`,
        tagline: preset.defaultServices[0]?.description || 'ارائه خدمات باکیفیت و تخصصی',
        brandTone: params.brandTone || preset.defaultTone,
        logo: params.localLogo || `/storage/sites/${params.handle}/assets/logo.webp`,
        heroImage: params.localHero || `/storage/sites/${params.handle}/assets/hero.webp`,
        phones: params.detectedPhones || [],
        whatsapp: params.detectedWhatsapp || null,
        socials: {
          instagram: params.handle,
          telegram: null,
        },
        addresses: params.detectedAddresses || [],
        services: preset.defaultServices.map((s, idx) => ({
          id: `srv-${idx + 1}`,
          title: s.title,
          description: s.description,
          image: params.localHero || `/storage/sites/${params.handle}/assets/hero.webp`,
        })),
        gallery: params.localGallery || [
          `/storage/sites/${params.handle}/assets/hero.webp`,
          `/storage/sites/${params.handle}/assets/logo.webp`,
        ],
        faqs: preset.defaultFaqs,
      },
      design: {
        template: params.template || preset.defaultTemplate,
        paletteId: params.paletteId || preset.defaultPaletteId,
        tokens: { ...palette.tokens },
        customLayoutSpec: params.customLayoutSpec || null,
      },
      sectionsOrder: [
        { key: 'hero', enabled: true },
        { key: 'services', enabled: true },
        { key: 'gallery', enabled: true },
        { key: 'steps', enabled: true },
        { key: 'testimonials', enabled: true },
        { key: 'faq', enabled: true },
        { key: 'booking', enabled: true },
        { key: 'contact', enabled: true },
      ],
      studioMeta: {
        aiEditsUsed: 0,
        aiEditsLimit: 3,
        showAppwebinoBadge: true,
      },
      publish: {
        mode: 'subdomain',
        subdomain: params.handle.replace(/[^a-zA-Z0-9]/g, '').toLowerCase(),
        customDomain: null,
        ownerPhone: params.detectedPhones?.[0] || null,
        consentAcceptedAt: null,
        status: 'draft',
      },
    };

    return SiteProjectConfigSchema.parse(config);
  }
}
