import {
  SiteProjectConfig,
  BusinessVertical,
  GenerationTier,
  parseInstagramBio,
} from '@instasite/shared';
import { FastProbeLayer, FastProbeResult, sanitizeHandle } from './layers/fast-probe.js';
import { SessionScraperLayer, SessionScraperResult } from './layers/session-scraper.js';
import { ReelExtractorLayer } from './layers/reel-extractor.js';
import { MediaOptimizer, OptimizedAsset } from './layers/media-optimizer.js';
import { CrawlCacheStore, CrawlCacheEntry } from './cache.js';
import { buildSiteConfigWithMeta, SiteConfigWithMeta, CrawlToConfigOptions } from './crawl-to-config.js';
import fs from 'node:fs/promises';
import path from 'node:path';

export type PipelineStage =
  | 'cache_check'
  | 'fast_probe'
  | 'avatar_ready'
  | 'scraping_posts'
  | 'extracting_reels'
  | 'optimizing_media'
  | 'ai_layout'
  | 'completed'
  | 'failed';

export interface PipelineProgressEvent {
  stage: PipelineStage;
  percent: number;
  messageFa: string;
  data?: any;
}

export interface CrawlPipelineOptions {
  handle: string;
  tier?: GenerationTier;
  vertical?: BusinessVertical;
  onProgress?: (event: PipelineProgressEvent) => void;
  storageBaseDir?: string;
  cachedConfig?: SiteProjectConfig | null;
  persistSiteConfig?: boolean;
}

export interface PipelineExecutionResult {
  handle: string;
  probe: FastProbeResult;
  scraper: SessionScraperResult;
  assets: {
    logo: OptimizedAsset;
    hero: OptimizedAsset;
    cards: OptimizedAsset[];
    gallery: OptimizedAsset[];
  };
  cleanedBio: string;
  phones: string[];
  addresses: Array<{ branch: string; text: string }>;
  whatsapp: string | null;
  cache?: CrawlCacheEntry;
  /** Canonical SiteProjectConfig produced by the crawl→config mapper (Task 3.1). */
  siteConfig?: SiteConfigWithMeta;
}

async function downloadImageBuffer(url: string): Promise<Buffer | undefined> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8_000) });
    if (!res.ok) {
      return undefined;
    }
    return Buffer.from(await res.arrayBuffer());
  } catch {
    return undefined;
  }
}

export class InstagramCrawlPipeline {
  private fastProbe = new FastProbeLayer();
  private sessionScraper = new SessionScraperLayer();
  private reelExtractor = new ReelExtractorLayer();
  private mediaOptimizer: MediaOptimizer;
  private cacheStore: CrawlCacheStore;

  constructor(storageBaseDir?: string) {
    this.mediaOptimizer = new MediaOptimizer(storageBaseDir);
    this.cacheStore = new CrawlCacheStore(storageBaseDir);
  }

  getCacheStore(): CrawlCacheStore {
    return this.cacheStore;
  }

  async run(options: CrawlPipelineOptions): Promise<PipelineExecutionResult> {
    const { handle, onProgress } = options;
    const cleanHandle = sanitizeHandle(handle);

    // Stage 1: Fast Probe
    onProgress?.({
      stage: 'fast_probe',
      percent: 15,
      messageFa: 'اتصال به اینستاگرام و بررسی اولیه پروفایل...',
    });

    let probeResult: FastProbeResult;
    let profileHtml: string;
    try {
      const probed = await this.fastProbe.probeWithHtml(cleanHandle || handle);
      probeResult = probed.result;
      profileHtml = probed.html;
    } catch (err) {
      onProgress?.({
        stage: 'failed',
        percent: 0,
        messageFa: err instanceof Error ? err.message : 'خطا در دریافت اطلاعات پروفایل اینستاگرام',
      });
      throw err;
    }

    onProgress?.({
      stage: 'avatar_ready',
      percent: 30,
      messageFa: 'دریافت تصویر پروفایل و مشخصات عمومی پیج...',
      data: {
        fullName: probeResult.fullName,
        handle: probeResult.handle,
      },
    });

    // Stage 2: Scrape real posts & highlights from embedded Relay JSON
    onProgress?.({
      stage: 'scraping_posts',
      percent: 50,
      messageFa: 'استخراج هایلایت‌های خدمات و متن پست‌ها...',
    });

    let scraperResult: SessionScraperResult;
    try {
      scraperResult = await this.sessionScraper.scrape(cleanHandle, profileHtml);
    } catch (err) {
      onProgress?.({
        stage: 'failed',
        percent: 0,
        messageFa: err instanceof Error ? err.message : 'خطا در استخراج پست‌های اینستاگرام',
      });
      throw err;
    }

    // Stage 3: Download & optimize real media to local WebP
    onProgress?.({
      stage: 'optimizing_media',
      percent: 75,
      messageFa: 'تبدیل و بهینه‌سازی تصاویر به فرمت فوق‌سریع WebP بدون وابستگی شبکه...',
    });

    let logoAsset: OptimizedAsset;
    if (probeResult.profilePicBuffer) {
      logoAsset = await this.mediaOptimizer.optimizeLogo(cleanHandle, probeResult.profilePicBuffer);
    } else {
      logoAsset = await this.mediaOptimizer.generatePlaceholderAsset(
        cleanHandle,
        'logo',
        'logo.webp',
        probeResult.fullName.substring(0, 15)
      );
    }

    const downloadedPostBuffers: Buffer[] = [];
    for (const post of scraperResult.posts) {
      if (!post.imageUrl) {
        continue;
      }
      const buffer = await downloadImageBuffer(post.imageUrl);
      if (!buffer) {
        continue;
      }
      try {
        const postAsset = await this.mediaOptimizer.optimizePostImage(
          cleanHandle,
          buffer,
          post.shortcode || post.id
        );
        post.localPath = postAsset.localPath;
        post.publicUrl = postAsset.publicUrl;
        post.sizeBytes = postAsset.sizeBytes;
        downloadedPostBuffers.push(buffer);
      } catch {
        // Skip corrupt/unsupported image buffer without fabricating a placeholder post
      }
    }

    let heroAsset: OptimizedAsset;
    if (downloadedPostBuffers.length > 0) {
      heroAsset = await this.mediaOptimizer.optimizeHero(cleanHandle, downloadedPostBuffers[0]);
    } else if (probeResult.profilePicBuffer) {
      heroAsset = await this.mediaOptimizer.optimizeHero(cleanHandle, probeResult.profilePicBuffer);
    } else {
      heroAsset = await this.mediaOptimizer.generatePlaceholderAsset(
        cleanHandle,
        'hero',
        'hero.webp',
        probeResult.fullName
      );
    }

    const galleryAssets: OptimizedAsset[] = [];
    const gallerySlice = downloadedPostBuffers.slice(0, 3);
    for (let i = 0; i < gallerySlice.length; i++) {
      const gAsset = await this.mediaOptimizer.optimizeCard(
        cleanHandle,
        gallerySlice[i],
        `gallery-${i + 1}.webp`
      );
      galleryAssets.push({ ...gAsset, type: 'gallery' });
    }

    const cardAssets: OptimizedAsset[] = [];
    const cardSlice =
      downloadedPostBuffers.length > 3
        ? downloadedPostBuffers.slice(3, 6)
        : downloadedPostBuffers.slice(0, 3);
    for (let i = 0; i < cardSlice.length; i++) {
      const cAsset = await this.mediaOptimizer.optimizeCard(
        cleanHandle,
        cardSlice[i],
        `service-${i + 1}.webp`
      );
      cardAssets.push(cAsset);
    }

    // Parse bio & contacts
    const parsedContacts = parseInstagramBio(
      probeResult.biography,
      scraperResult.posts.map((p) => p.caption)
    );

    const result: PipelineExecutionResult = {
      handle: cleanHandle,
      probe: probeResult,
      scraper: scraperResult,
      assets: {
        logo: logoAsset,
        hero: heroAsset,
        cards: cardAssets,
        gallery: galleryAssets,
      },
      cleanedBio: parsedContacts.cleanedBio,
      phones: parsedContacts.allPhones,
      addresses: parsedContacts.addresses,
      whatsapp: parsedContacts.whatsapp,
    };

    result.cache = await this.cacheStore.set(cleanHandle, result);

    // ── Task 3.1: Map crawl output → canonical SiteProjectConfig ──────────────
    const mapOptions: CrawlToConfigOptions = {
      vertical: options.vertical,
      tier: options.tier,
      fetchedAt: result.cache.fetchedAt,
    };
    result.siteConfig = buildSiteConfigWithMeta(result, mapOptions);

    // Persist site-config.json next to crawl-cache.json
    if (options.persistSiteConfig !== false) await this.saveSiteConfig(cleanHandle, result.siteConfig);

    onProgress?.({
      stage: 'completed',
      percent: 100,
      messageFa: 'مپینگ اطلاعات اینستاگرام به کانفیگ سایت با موفقیت به پایان رسید.',
    });

    return result;
  }

  /**
   * Saves the canonical SiteConfigWithMeta to
   * `storage/sites/{handle}/site-config.json` alongside crawl-cache.json.
   */
  async saveSiteConfig(handle: string, siteConfig: SiteConfigWithMeta): Promise<void> {
    const cacheFilePath = this.cacheStore.getCacheFilePath(handle);
    const siteConfigPath = path.join(path.dirname(cacheFilePath), 'site-config.json');
    await fs.mkdir(path.dirname(siteConfigPath), { recursive: true });
    await fs.writeFile(siteConfigPath, JSON.stringify(siteConfig, null, 2), 'utf8');
  }
}
