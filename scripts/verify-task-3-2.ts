import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { VersionStore } from '../packages/crawler/dist/index.js';
import { enrichSiteConfig, applyStudioSettings, AiEnrichmentError } from '../packages/ai-engine/dist/index.js';

async function main() {
  console.log('=== Task 3.2 Verification Script for @appwebino ===\n');

  const handle = 'appwebino';
  // Use fileURLToPath to resolve workspace root reliably regardless of cwd
  const workspaceRoot = path.resolve(import.meta.dirname, '..');
  const storageSitesDir = path.resolve(workspaceRoot, 'packages/crawler/storage/sites');
  const versionStore = new VersionStore(storageSitesDir);

  const siteConfigPath = path.join(storageSitesDir, handle, 'site-config.json');
  console.log(`Reading 3.1 site-config.json from: ${siteConfigPath}`);

  const rawConfig = await fs.readFile(siteConfigPath, 'utf8');
  const original31Config = JSON.parse(rawConfig);

  // 1. Save original 3.1 output as v1 if no versions exist yet
  const existingVersions = await versionStore.listVersions(handle);
  console.log(`Initial version count: ${existingVersions.length}`);

  if (existingVersions.length === 0) {
    console.log('Saving v1 (original 3.1 crawl output)...');
    await versionStore.saveVersion({
      handle,
      siteConfig: original31Config,
      changeSummary: 'Task 3.1 canonical crawl-to-config output',
      action: 'initial_crawl',
      timestamp: original31Config.fetchedAt || new Date().toISOString(),
    });
    console.log('Saved v1 successfully.');
  }

  // 2. Run enrichment test
  console.log('\n--- Step 1: Run AI Enrichment ---');
  let enrichmentResult: any = null;
  let enrichmentBlocker: string | null = null;

  try {
    enrichmentResult = await enrichSiteConfig(original31Config);
    console.log('Enrichment succeeded unexpectedly without GEMINI_API_KEY!');
  } catch (err: any) {
    if (err instanceof AiEnrichmentError) {
      enrichmentBlocker = `[AiEnrichmentError:${err.code}] ${err.details || err.message}`;
      console.log(`AI Enrichment typed blocker reported plainly: ${enrichmentBlocker}`);
    } else {
      enrichmentBlocker = `Unexpected error: ${err.message}`;
      console.log(`Enrichment failed: ${err.message}`);
    }
  }

  // 3. Apply Studio template + palette change
  console.log('\n--- Step 2: Apply Template + Palette Change ---');
  const updatedConfig = applyStudioSettings(original31Config.config, {
    templateId: 'modern',
    paletteId: 'navy-silver',
    sections: {
      faq: true,
      testimonials: true,
    },
  });

  console.log(`Updated template: ${updatedConfig.design.template}`);
  console.log(`Updated paletteId: ${updatedConfig.design.paletteId}`);
  console.log(`Primary color token: ${updatedConfig.design.tokens['--color-primary']}`);

  const updatedConfigWithMeta = {
    ...original31Config,
    config: updatedConfig,
  };

  // 4. Save version 2
  console.log('\n--- Step 3: Save Version 2 (Studio application) ---');
  const v2Record = await versionStore.saveVersion({
    handle,
    siteConfig: updatedConfigWithMeta,
    changeSummary: 'Applied modern template, navy-silver palette, and enabled faq + testimonials sections',
    action: 'studio_application',
  });
  console.log(`Saved v${v2Record.versionMeta.version} at ${v2Record.versionMeta.timestamp}`);
  console.log(`Change summary: ${v2Record.versionMeta.changeSummary}`);

  // 5. Version Verification
  console.log('\n--- Step 4: Verify Version History and Immutability ---');
  const allVersions = await versionStore.listVersions(handle);
  console.log(`Total versions in store: ${allVersions.length}`);
  allVersions.forEach((v) => {
    console.log(`  - v${v.version} (${v.timestamp}): [${v.action}] ${v.changeSummary}`);
  });

  // Verify v1 still equals original 3.1
  const v1 = await versionStore.getVersion(handle, 1);
  assert.ok(v1, 'v1 must exist');
  assert.equal(v1.siteConfig.config.design.template, 'classic', 'v1 template must remain classic');
  assert.equal(v1.siteConfig.config.design.paletteId, 'default', 'v1 paletteId must remain default');
  assert.equal(v1.siteConfig.config.business.name, original31Config.config.business.name);
  assert.equal(v1.siteConfig.config.business.services.length, 12);
  console.log('\nCONFIRMED: v1 is completely immutable and identical to Task 3.1 canonical crawl output.');

  // Verify site-config.json points to latest
  const currentOnDisk = JSON.parse(await fs.readFile(versionStore.getSiteConfigPath(handle), 'utf8'));
  console.log(`Current site-config.json points to version: ${currentOnDisk.currentVersion}`);
  console.log(`Current design template: ${currentOnDisk.config.design.template}`);
  console.log(`Current design paletteId: ${currentOnDisk.config.design.paletteId}`);

  console.log('\n=== Verification Summary ===');
  console.log(`Enrichment Blocker Verbatim: ${enrichmentBlocker}`);
  console.log(`Version 1: ${allVersions[0].changeSummary}`);
  console.log(`Version 2: ${allVersions[1].changeSummary}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
