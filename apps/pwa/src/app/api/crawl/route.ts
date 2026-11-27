import { NextResponse } from 'next/server';
import path from 'node:path';
import fs from 'node:fs';
import { InstagramCrawlPipeline, CrawlerError, crawlResultToSiteConfig } from '@instasite/crawler';
import { InstasiteAiClient } from '@instasite/ai-engine';
import { logger } from '@instasite/shared';
import { store } from '../../../lib/store';
import { getAuthSession, getCorsHeaders } from '../../../lib/auth';

function resolveStorageBaseDir(): string {
  if (process.env.STORAGE_BASE_DIR) return path.resolve(process.env.STORAGE_BASE_DIR);
  let dir = process.cwd();
  for (let i = 0; i < 4; i++) {
    const candidate = path.join(dir, 'storage', 'sites');
    if (fs.existsSync(candidate) || fs.existsSync(path.join(dir, 'pnpm-workspace.yaml'))) {
      return candidate;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return path.resolve(process.cwd(), 'storage/sites');
}

export async function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

export async function POST(request: Request) {
  const corsHeaders = getCorsHeaders(request);
  try {
    const body = await request.json();
    const rawHandle = body.handle || '';
    const tier = body.tier || 'fast';
    const vertical = body.vertical || 'corporate';

    // Clean handle: remove @, URLs, trailing slashes
    const cleanHandle = rawHandle
      .replace(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\//, '')
      .replace(/[@/]/g, '')
      .trim()
      .toLowerCase();

    if (!cleanHandle) {
      return NextResponse.json(
        { success: false, error: 'لطفاً آی‌دی پیج اینستاگرام را وارد کنید.' },
        { status: 400, headers: corsHeaders }
      );
    }

    const projectId = `proj_${cleanHandle}_${Date.now()}`;
    const isMock = process.env.CRAWL_MOCK === 'true';

    let config;

    if (isMock) {
      // Explicit Mock Mode ONLY when CRAWL_MOCK=true
      const aiClient = new InstasiteAiClient({ isMockMode: true });
      if (tier === 'custom') {
        config = await aiClient.generateCustomSite({
          projectId,
          handle: cleanHandle,
          vertical,
          bioText: `پیج آزمایشی ${cleanHandle}`,
          localLogo: `/storage/sites/${cleanHandle}/assets/logo.webp`,
          localHero: `/storage/sites/${cleanHandle}/assets/hero.webp`,
          localGallery: [`/storage/sites/${cleanHandle}/assets/gallery-1.webp`],
        });
      } else {
        config = await aiClient.generateFastSite({
          projectId,
          handle: cleanHandle,
          vertical,
          bioText: `پیج آزمایشی ${cleanHandle}`,
          captions: ['پست شماره ۱', 'پست شماره ۲'],
          detectedName: `کسب‌وکار ${cleanHandle}`,
          detectedPhones: [],
          detectedAddresses: [],
          detectedWhatsapp: null,
          localLogo: `/storage/sites/${cleanHandle}/assets/logo.webp`,
          localHero: `/storage/sites/${cleanHandle}/assets/hero.webp`,
          localGallery: [`/storage/sites/${cleanHandle}/assets/gallery-1.webp`],
        });
      }
    } else {
      // REAL CRAWL PIPELINE -> crawl-to-config
      const storageBaseDir = resolveStorageBaseDir();
      const pipeline = new InstagramCrawlPipeline(storageBaseDir);

      try {
        const crawlResult = await pipeline.run({
          handle: cleanHandle,
          tier,
          vertical,
        });

        // Use canonical SiteProjectConfig produced by crawl-to-config
        config = crawlResult.siteConfig?.config || crawlResultToSiteConfig(crawlResult, { vertical, tier });
      } catch (err: any) {
        // If live Instagram rate-limits and fallback to committed cache fixture is requested
        if (
          (err instanceof CrawlerError || err?.code === 'RATE_LIMITED') &&
          (body.allowCacheFallback === true || request.headers.get('x-fallback-to-cache') === 'true')
        ) {
          const siteDir = path.join(storageBaseDir, cleanHandle);
          const cachePath = path.join(siteDir, 'crawl-cache.json');
          const siteConfigPath = path.join(siteDir, 'site-config.json');

          if (fs.existsSync(siteConfigPath)) {
            const raw = fs.readFileSync(siteConfigPath, 'utf8');
            const parsed = JSON.parse(raw);
            config = parsed.config || parsed.siteConfig || parsed;
          } else if (fs.existsSync(cachePath)) {
            const rawCache = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
            const rawData = JSON.parse(rawCache.rawDataJson);
            const assetsManifest = JSON.parse(rawCache.assetsManifestJson);
            config = crawlResultToSiteConfig({
              handle: cleanHandle,
              probe: rawData.probe,
              scraper: rawData.scraper,
              assets: assetsManifest.assets,
              cleanedBio: rawData.cleanedBio,
              phones: rawData.phones,
              addresses: rawData.addresses,
              whatsapp: rawData.whatsapp,
            }, { vertical, tier });
          } else {
            throw err;
          }
        } else {
          throw err;
        }
      }
    }

    // Save project (with owner if user is logged in)
    const auth = getAuthSession(request);
    store.saveProject(config, auth?.user?.id || null);

    return NextResponse.json(
      {
        success: true,
        projectId: config.projectId,
        config,
      },
      { status: 200, headers: corsHeaders }
    );
  } catch (err: any) {
    logger.error('crawl', err?.message || 'Instagram crawl pipeline error', err, {
      code: err?.code,
      handle: err?.handle,
    });

    if (err instanceof CrawlerError || err?.code) {
      const status =
        err.code === 'HANDLE_NOT_FOUND' ? 404 :
        err.code === 'PRIVATE_ACCOUNT' ? 403 :
        err.code === 'RATE_LIMITED' ? 429 :
        err.code === 'NETWORK_ERROR' ? 502 :
        err.code === 'PARSE_ERROR' ? 502 : 500;

      return NextResponse.json(
        {
          success: false,
          error: err.message,
          code: err.code,
          handle: err.handle || '',
        },
        { status, headers: corsHeaders }
      );
    }

    return NextResponse.json(
      { success: false, error: err.message || 'خطای پردازش پایپ‌لاین' },
      { status: 500, headers: corsHeaders }
    );
  }
}
