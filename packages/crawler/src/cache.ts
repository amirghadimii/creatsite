import fs from 'node:fs/promises';
import path from 'node:path';
import type { CrawlCacheDbRecord } from '@instasite/shared';
import type { PipelineExecutionResult } from './pipeline.js';
import { sanitizeHandle } from './layers/fast-probe.js';

export interface CrawlCacheEntry extends CrawlCacheDbRecord {
  fetchedAt: string;
}

const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;

export class CrawlCacheStore {
  private memoryCache = new Map<string, CrawlCacheEntry>();
  private baseStorageDir: string;

  constructor(baseStorageDir?: string) {
    this.baseStorageDir = baseStorageDir || path.resolve(process.cwd(), 'storage/sites');
  }

  getCacheFilePath(handle: string): string {
    const cleanHandle = sanitizeHandle(handle);
    return path.join(this.baseStorageDir, cleanHandle, 'crawl-cache.json');
  }

  async set(
    handle: string,
    result: PipelineExecutionResult,
    ttlMs = DEFAULT_TTL_MS
  ): Promise<CrawlCacheEntry> {
    const cleanHandle = sanitizeHandle(handle);
    const now = new Date();
    const fetchedAt = now.toISOString();
    const expiresAt = new Date(now.getTime() + ttlMs).toISOString();

    const { profilePicBuffer: _discardedBuffer, ...serializableProbe } = result.probe;
    const serializablePosts = result.scraper.posts.map(({ imageBuffer: _imgBuf, ...post }) => post);

    const rawDataJson = JSON.stringify({
      fetchedAt,
      probe: serializableProbe,
      scraper: {
        ...result.scraper,
        posts: serializablePosts,
      },
      cleanedBio: result.cleanedBio,
      phones: result.phones,
      addresses: result.addresses,
      whatsapp: result.whatsapp,
    });

    const assetsManifestJson = JSON.stringify({
      fetchedAt,
      assets: result.assets,
      postAssets: serializablePosts.map((p) => ({
        id: p.id,
        shortcode: p.shortcode,
        type: p.type,
        imageUrl: p.imageUrl,
        localPath: p.localPath,
        publicUrl: p.publicUrl,
        sizeBytes: p.sizeBytes,
      })),
    });

    const entry: CrawlCacheEntry = {
      handle: cleanHandle,
      rawDataJson,
      assetsManifestJson,
      expiresAt,
      fetchedAt,
    };

    this.memoryCache.set(cleanHandle, entry);

    const cachePath = this.getCacheFilePath(cleanHandle);
    await fs.mkdir(path.dirname(cachePath), { recursive: true });
    await fs.writeFile(cachePath, JSON.stringify(entry, null, 2), 'utf8');

    return entry;
  }

  async get(handle: string): Promise<CrawlCacheEntry | null> {
    const cleanHandle = sanitizeHandle(handle);
    const inMem = this.memoryCache.get(cleanHandle);
    if (inMem) {
      if (Date.parse(inMem.expiresAt) > Date.now()) {
        return inMem;
      }
      this.memoryCache.delete(cleanHandle);
    }

    const cachePath = this.getCacheFilePath(cleanHandle);
    try {
      const raw = await fs.readFile(cachePath, 'utf8');
      const parsed = JSON.parse(raw) as CrawlCacheEntry;
      if (parsed && parsed.handle === cleanHandle && Date.parse(parsed.expiresAt) > Date.now()) {
        this.memoryCache.set(cleanHandle, parsed);
        return parsed;
      }
    } catch {
      // Cache miss or unreadable file
    }
    return null;
  }
}
