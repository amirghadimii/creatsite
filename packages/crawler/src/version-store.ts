/**
 * version-store.ts
 *
 * Task 3.2 — Versioning
 *
 * Every enrichment or studio application saves a new immutable version under
 * `storage/sites/{handle}/versions/v{n}.json` with a timestamp and a change summary.
 * The current `site-config.json` points at the latest version.
 * Nothing overwrites history.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import type { SiteConfigWithMeta } from './crawl-to-config.js';
import { sanitizeHandle } from './layers/fast-probe.js';

export interface SiteVersionMeta {
  version: number;
  timestamp: string;
  changeSummary: string;
  action: 'initial_crawl' | 'ai_enrichment' | 'studio_application' | 'manual_edit';
}

export interface SiteConfigVersionedRecord {
  versionMeta: SiteVersionMeta;
  siteConfig: SiteConfigWithMeta;
}

export class VersionStore {
  private baseStorageDir: string;

  constructor(baseStorageDir?: string) {
    this.baseStorageDir = baseStorageDir || path.resolve(process.cwd(), 'storage/sites');
  }

  getSiteDir(handle: string): string {
    const cleanHandle = sanitizeHandle(handle);
    return path.join(this.baseStorageDir, cleanHandle);
  }

  getVersionsDir(handle: string): string {
    return path.join(this.getSiteDir(handle), 'versions');
  }

  getSiteConfigPath(handle: string): string {
    return path.join(this.getSiteDir(handle), 'site-config.json');
  }

  /**
   * List all saved versions for a handle, sorted ascending by version number.
   */
  async listVersions(handle: string): Promise<SiteVersionMeta[]> {
    const versionsDir = this.getVersionsDir(handle);
    try {
      const files = await fs.readdir(versionsDir);
      const versionFiles = files
        .filter((f) => /^v\d+\.json$/.test(f))
        .sort((a, b) => {
          const numA = parseInt(a.slice(1, -5), 10);
          const numB = parseInt(b.slice(1, -5), 10);
          return numA - numB;
        });

      const records: SiteVersionMeta[] = [];
      for (const file of versionFiles) {
        const filePath = path.join(versionsDir, file);
        const raw = await fs.readFile(filePath, 'utf8');
        const parsed = JSON.parse(raw) as SiteConfigVersionedRecord;
        if (parsed?.versionMeta) {
          records.push(parsed.versionMeta);
        }
      }
      return records;
    } catch (err: any) {
      if (err.code === 'ENOENT') {
        return [];
      }
      throw err;
    }
  }

  /**
   * Read a specific immutable version, e.g. version = 1 reads v1.json.
   */
  async getVersion(handle: string, versionNumber: number): Promise<SiteConfigVersionedRecord | null> {
    const versionFile = path.join(this.getVersionsDir(handle), `v${versionNumber}.json`);
    try {
      const raw = await fs.readFile(versionFile, 'utf8');
      return JSON.parse(raw) as SiteConfigVersionedRecord;
    } catch (err: any) {
      if (err.code === 'ENOENT') {
        return null;
      }
      throw err;
    }
  }

  /**
   * Save a new version under versions/v{n}.json and update current site-config.json.
   * Nothing overwrites existing version files.
   */
  async saveVersion(params: {
    handle: string;
    siteConfig: SiteConfigWithMeta;
    changeSummary: string;
    action: SiteVersionMeta['action'];
    timestamp?: string;
  }): Promise<SiteConfigVersionedRecord> {
    const cleanHandle = sanitizeHandle(params.handle);
    const versionsDir = this.getVersionsDir(cleanHandle);
    await fs.mkdir(versionsDir, { recursive: true });

    // Find the next available version number
    const existing = await this.listVersions(cleanHandle);
    const nextVersionNum = existing.length > 0 ? Math.max(...existing.map((v) => v.version)) + 1 : 1;

    const versionMeta: SiteVersionMeta = {
      version: nextVersionNum,
      timestamp: params.timestamp || new Date().toISOString(),
      changeSummary: params.changeSummary,
      action: params.action,
    };

    const record: SiteConfigVersionedRecord = {
      versionMeta,
      siteConfig: params.siteConfig,
    };

    // 1. Write immutable v{n}.json (flag wx prevents accidental overwriting)
    const versionPath = path.join(versionsDir, `v${nextVersionNum}.json`);
    await fs.writeFile(versionPath, JSON.stringify(record, null, 2), { encoding: 'utf8', flag: 'wx' });

    // 2. Point current site-config.json to latest
    // Wrap with version reference metadata while preserving canonical SiteConfigWithMeta shape
    const siteConfigPath = this.getSiteConfigPath(cleanHandle);
    const currentPayload = {
      ...params.siteConfig,
      currentVersion: nextVersionNum,
      versionMeta,
    };
    await fs.writeFile(siteConfigPath, JSON.stringify(currentPayload, null, 2), 'utf8');

    return record;
  }
}
