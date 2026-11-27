import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { VersionStore } from './version-store.js';
import type { SiteConfigWithMeta } from './crawl-to-config.js';

function createDummyConfig(handle: string): SiteConfigWithMeta {
  return {
    sourceHandle: handle,
    fetchedAt: '2026-11-25T13:00:00.000Z',
    isDemo: false,
    summary: {
      name: `Test Business ${handle}`,
      biography: 'Bio text',
      serviceCount: 1,
      galleryCount: 1,
      phonesFound: 0,
      hasWhatsapp: false,
      externalUrl: null,
      highlightCount: 0,
      postCount: 1,
    },
    config: {
      projectId: `crawl-${handle}`,
      tier: 'fast',
      business: {
        handle,
        vertical: 'corporate',
        name: `Test Business ${handle}`,
        tagline: '',
        brandTone: '',
        logo: `/storage/sites/${handle}/assets/logo.webp`,
        heroImage: `/storage/sites/${handle}/assets/hero.webp`,
        phones: [],
        whatsapp: null,
        socials: { instagram: `https://instagram.com/${handle}`, telegram: null },
        addresses: [],
        services: [{ id: 'svc-1', title: 'Service 1', description: '', image: `/storage/sites/${handle}/assets/s1.webp` }],
        gallery: [`/storage/sites/${handle}/assets/s1.webp`],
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
      sectionsOrder: [{ key: 'hero', enabled: true }, { key: 'contact', enabled: true }],
      studioMeta: { aiEditsUsed: 0, aiEditsLimit: 3, showAppwebinoBadge: true },
      publish: {
        mode: 'subdomain',
        subdomain: handle,
        customDomain: null,
        ownerPhone: null,
        consentAcceptedAt: null,
        status: 'draft',
      },
    },
  };
}

describe('VersionStore Tests', () => {
  it('should save immutable versions sequentially under versions/v{n}.json without overwriting', async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'version-store-test-'));
    try {
      const store = new VersionStore(tempDir);
      const handle = 'testsite';

      // 1. Initial crawl version
      const v1Config = createDummyConfig(handle);
      const rec1 = await store.saveVersion({
        handle,
        siteConfig: v1Config,
        changeSummary: 'Initial crawl output from Task 3.1',
        action: 'initial_crawl',
      });
      assert.equal(rec1.versionMeta.version, 1);
      assert.equal(rec1.versionMeta.action, 'initial_crawl');

      // 2. Second version (e.g. AI enrichment or studio edit)
      const v2Config = {
        ...v1Config,
        config: {
          ...v1Config.config,
          business: {
            ...v1Config.config.business,
            tagline: 'Enriched tagline',
          },
        },
      };
      const rec2 = await store.saveVersion({
        handle,
        siteConfig: v2Config,
        changeSummary: 'AI enrichment applied: tagline and FAQ added',
        action: 'ai_enrichment',
      });
      assert.equal(rec2.versionMeta.version, 2);

      // Verify list of versions
      const versionList = await store.listVersions(handle);
      assert.equal(versionList.length, 2);
      assert.equal(versionList[0].version, 1);
      assert.equal(versionList[1].version, 2);

      // Verify v1 still equals original
      const readV1 = await store.getVersion(handle, 1);
      assert.ok(readV1);
      assert.equal(readV1.versionMeta.version, 1);
      assert.equal(readV1.siteConfig.config.business.tagline, '');

      // Verify v2 has new content
      const readV2 = await store.getVersion(handle, 2);
      assert.ok(readV2);
      assert.equal(readV2.versionMeta.version, 2);
      assert.equal(readV2.siteConfig.config.business.tagline, 'Enriched tagline');

      // Verify site-config.json points to latest (version 2)
      const siteConfigRaw = await fs.readFile(store.getSiteConfigPath(handle), 'utf8');
      const currentConfig = JSON.parse(siteConfigRaw);
      assert.equal(currentConfig.currentVersion, 2);
      assert.equal(currentConfig.config.business.tagline, 'Enriched tagline');
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });
});
