import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import type { SiteProjectConfig } from '@instasite/shared';
import { resolveSiteStorageDir } from '@instasite/crawler/dist/site-storage.js';

/**
 * Resolves the absolute directory where crawled/configured sites reside.
 */
export function resolveSitesStorageDir(customDir?: string): string {
  if (customDir) return path.resolve(customDir);
  if (process.env.STORAGE_DIR || process.env.STORAGE_BASE_DIR) return resolveSiteStorageDir();

  const candidates = [
    path.resolve(process.cwd(), '../../storage/sites'),           // monorepo root (apps/renderer → ../../)
    path.resolve(process.cwd(), 'storage/sites'),                  // if cwd is monorepo root
    path.resolve(process.cwd(), '../../packages/crawler/storage/sites'), // legacy path
    path.resolve(process.cwd(), 'packages/crawler/storage/sites'), // legacy path
    path.resolve(process.cwd(), '../crawler/storage/sites'),       // legacy path
  ];

  for (const c of candidates) {
    if (fs.existsSync(c)) {
      return c;
    }
  }

  // Fallback to default monorepo layout
  return resolveSiteStorageDir();
}

export interface LoadedSiteConfig {
  config: SiteProjectConfig;
  version: number;
  sourceHandle: string;
}

/**
 * Reads any site's current SiteProjectConfig by handle/slug.
 * Looks for site-config.json and respects the version pointed at by currentVersion.
 * Returns null if the slug or config is not found.
 */
export async function getSiteConfig(
  slugOrHandle: string,
  storageDir?: string
): Promise<LoadedSiteConfig | null> {
  if (!slugOrHandle) return null;
  const cleanHandle = slugOrHandle.trim().replace(/^@/, '').toLowerCase();
  if (!/^(?!.*\.\.)[a-z0-9_][a-z0-9._-]{0,62}$/.test(cleanHandle)) return null;

  const baseDir = resolveSitesStorageDir(storageDir);
  const siteDir = path.join(baseDir, cleanHandle);
  const siteConfigPath = path.join(siteDir, 'site-config.json');

  try {
    const raw = await fsp.readFile(siteConfigPath, 'utf8');
    const parsed = JSON.parse(raw);

    let currentVersion = typeof parsed.currentVersion === 'number' ? parsed.currentVersion : undefined;
    let effectiveConfig: SiteProjectConfig | null = null;

    // Check if versions directory exists
    const versionsDir = path.join(siteDir, 'versions');
    let highestVersion = 1;
    if (fs.existsSync(versionsDir)) {
      try {
        const vFiles = await fsp.readdir(versionsDir);
        const vNums = vFiles
          .map((f) => {
            const m = f.match(/^v(\d+)\.json$/);
            return m ? parseInt(m[1], 10) : 0;
          })
          .filter((n) => n > 0);
        if (vNums.length > 0) {
          highestVersion = Math.max(...vNums);
        }
      } catch {
        // ignore
      }
    }

    const versionToLoad = currentVersion ?? (fs.existsSync(versionsDir) ? highestVersion : undefined);

    // If a version number is determined, try reading that specific immutable version
    if (versionToLoad && !parsed.publishedAt) {
      const versionFile = path.join(siteDir, 'versions', `v${versionToLoad}.json`);
      try {
        const vRaw = await fsp.readFile(versionFile, 'utf8');
        const vParsed = JSON.parse(vRaw);
        if (vParsed?.siteConfig?.config) {
          effectiveConfig = vParsed.siteConfig.config;
          currentVersion = versionToLoad;
        }
      } catch {
        // Fall back to parsed.config if version file cannot be read
      }
    }

    if (!effectiveConfig) {
      effectiveConfig = parsed.config || (parsed.projectId ? parsed : null);
    }

    if (!effectiveConfig || !effectiveConfig.business || !effectiveConfig.design) {
      return null;
    }

    return {
      config: effectiveConfig,
      version: currentVersion,
      sourceHandle: parsed.sourceHandle || cleanHandle,
    };
  } catch (err: any) {
    if (err.code === 'ENOENT') {
      const sourceHandle = cleanHandle.replace(/^ig(?=-u)/, '').replace(/-d/g, '.').replace(/-u/g, '_');
      if (sourceHandle !== cleanHandle) {
        const source = await getSiteConfig(sourceHandle, baseDir);
        if (source?.config.publish.subdomain === cleanHandle) return source;
      }
      return null;
    }
    console.error(`[config-loader] Error reading config for "${cleanHandle}":`, err);
    return null;
  }
}
