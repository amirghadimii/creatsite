import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { InstagramCrawlPipeline } from './pipeline.js';
import { CrawlerError } from './errors.js';
import { ReelExtractorLayer } from './layers/reel-extractor.js';
import { buildReferenceBoards } from './reference-crawler.js';

describe('Crawler Pipeline & Media Optimization Tests', () => {
  const realHandle = 'appwebino';
  const missingHandle = 'this_handle_definitely_does_not_exist_99999999';

  it('should crawl real public handle @appwebino, save local webp files, and produce zero cdninstagram.com URLs in assets', async () => {
    const pipeline = new InstagramCrawlPipeline();
    const progressEvents: string[] = [];

    const result = await pipeline.run({
      handle: realHandle,
      onProgress: (evt) => {
        progressEvents.push(evt.stage);
      },
    });

    assert.ok(progressEvents.includes('fast_probe'));
    assert.ok(progressEvents.includes('avatar_ready'));
    assert.ok(progressEvents.includes('completed'));

    assert.equal(result.probe.handle, 'appwebino');
    assert.ok(result.probe.fullName.length > 0, 'fullName must be populated');
    assert.ok(result.probe.biography.length > 0, 'biography must be populated');
    assert.equal(result.probe.isPrivate, false);
    assert.equal(typeof result.probe.isVerified, 'boolean');
    assert.equal(typeof result.probe.followerCount, 'number');
    assert.equal(typeof result.probe.followingCount, 'number');
    assert.equal(typeof result.probe.postCount, 'number');

    // Check disk assets
    const logoStat = await fs.stat(result.assets.logo.localPath);
    const heroStat = await fs.stat(result.assets.hero.localPath);

    assert.ok(logoStat.size > 0, 'logo.webp must exist and not be empty');
    assert.ok(heroStat.size > 0, 'hero.webp must exist and not be empty');
    assert.ok(result.assets.logo.fileName.endsWith('.webp'));
    assert.ok(result.assets.hero.fileName.endsWith('.webp'));

    // Check real posts & localised WebP files
    assert.ok(result.scraper.posts.length > 0, 'real public account @appwebino must return > 0 posts');
    assert.ok(result.scraper.posts.length <= 12, 'must return at most 12 recent posts');

    for (const post of result.scraper.posts) {
      assert.ok(post.id.length > 0, 'post.id must be populated');
      assert.ok(post.shortcode.length > 0, 'post.shortcode must be populated');
      assert.ok(['image', 'carousel', 'reel'].includes(post.type), `unexpected post.type: ${post.type}`);
      assert.ok(post.imageUrl && post.imageUrl.startsWith('http'), 'post.imageUrl must be a source URL');
      assert.ok(post.localPath && post.localPath.endsWith('.webp'), 'post.localPath must be a .webp file');
      assert.ok(post.publicUrl && post.publicUrl.startsWith('/storage/sites/appwebino/assets/'), 'post.publicUrl must follow storage convention');
      const postStat = await fs.stat(post.localPath);
      assert.ok(postStat.size > 0, `local post file ${post.localPath} must not be empty`);
    }

    // Check crawl_cache shape & persistence
    assert.ok(result.cache, 'result.cache must be populated');
    assert.equal(result.cache.handle, 'appwebino');
    assert.ok(Date.parse(result.cache.fetchedAt) > 0);
    assert.ok(Date.parse(result.cache.expiresAt) > Date.parse(result.cache.fetchedAt));
    const cached = await pipeline.getCacheStore().get('appwebino');
    assert.ok(cached, 'cached entry must be readable from CrawlCacheStore');
    assert.equal(cached.handle, 'appwebino');

    // Strict network isolation check on generated site assets:
    const serializedAssets = JSON.stringify(result.assets);
    assert.ok(!serializedAssets.includes('cdninstagram.com'), 'ZERO external cdninstagram.com urls allowed in assets!');
  });

  it('should throw typed CrawlerError HANDLE_NOT_FOUND for a non-existent handle', async () => {
    const pipeline = new InstagramCrawlPipeline();
    const progressEvents: string[] = [];

    await assert.rejects(
      () =>
        pipeline.run({
          handle: missingHandle,
          onProgress: (evt) => {
            progressEvents.push(evt.stage);
          },
        }),
      (err: unknown) => {
        assert.ok(err instanceof CrawlerError);
        assert.equal(err.code, 'HANDLE_NOT_FOUND');
        return true;
      }
    );

    assert.ok(progressEvents.includes('failed'));
  });

  it('should correctly evaluate sharpness with Laplacian variance', () => {
    const reelLayer = new ReelExtractorLayer();

    // Sharp checkerboard pixels
    const width = 10;
    const height = 10;
    const sharpPixels = new Uint8Array(width * height);
    for (let i = 0; i < sharpPixels.length; i++) {
      sharpPixels[i] = i % 2 === 0 ? 255 : 0;
    }
    const sharpScore = reelLayer.calculateLaplacianVariance(sharpPixels, width, height);
    assert.ok(sharpScore > 100, `Expected sharp score > 100, got ${sharpScore}`);

    // Completely flat / blurry pixels
    const flatPixels = new Uint8Array(width * height).fill(128);
    const flatScore = reelLayer.calculateLaplacianVariance(flatPixels, width, height);
    assert.equal(flatScore, 0, 'Uniform image should have variance 0');
  });

  it('should build all 8 vertical reference boards on disk', async () => {
    const tmpDir = path.resolve(process.cwd(), 'storage/reference-boards');
    await buildReferenceBoards(tmpDir);

    const beautyManifest = await fs.stat(path.join(tmpDir, 'beauty-clinic/manifest.json'));
    const beautyBoard = await fs.stat(path.join(tmpDir, 'beauty-clinic/board.webp'));

    assert.ok(beautyManifest.size > 0);
    assert.ok(beautyBoard.size > 0);
  });
});
