import { InstagramCrawlPipeline, CrawlerError } from './index.js';

async function main() {
  const pipeline = new InstagramCrawlPipeline();

  console.log('=== 1. Real public profile + posts: @appwebino ===');
  const result = await pipeline.run({ handle: '@appwebino' });
  const { profilePicBuffer, ...printableProbe } = result.probe;

  console.log(
    JSON.stringify(
      {
        profile: {
          ...printableProbe,
          profilePicBufferBytes: profilePicBuffer ? profilePicBuffer.byteLength : 0,
        },
        postsCount: result.scraper.posts.length,
        limitReason: result.scraper.limitReason ?? null,
        highlights: result.scraper.highlights,
        posts: result.scraper.posts.map((p) => ({
          id: p.id,
          shortcode: p.shortcode,
          type: p.type,
          imageUrl: p.imageUrl,
          localPath: p.localPath,
          publicUrl: p.publicUrl,
          sizeBytes: p.sizeBytes,
          timestamp: p.timestamp ?? null,
          likesCount: p.likesCount ?? null,
          commentsCount: p.commentsCount ?? null,
          captionPreview: p.caption.slice(0, 80).replace(/\n/g, ' '),
        })),
        cache: result.cache
          ? {
              handle: result.cache.handle,
              fetchedAt: result.cache.fetchedAt,
              expiresAt: result.cache.expiresAt,
              cacheFilePath: pipeline.getCacheStore().getCacheFilePath(result.handle),
            }
          : null,
      },
      null,
      2
    )
  );

  console.log('\n=== 2. Non-existent handle: @this_handle_definitely_does_not_exist_99999999 ===');
  try {
    await pipeline.run({ handle: 'this_handle_definitely_does_not_exist_99999999' });
    console.error('ERROR: Expected CrawlerError but succeeded');
    process.exitCode = 1;
  } catch (err) {
    if (err instanceof CrawlerError) {
      console.log(
        JSON.stringify(
          {
            name: err.name,
            code: err.code,
            handle: err.handle,
            message: err.message,
          },
          null,
          2
        )
      );
    } else {
      console.error('Unexpected error:', err);
      process.exitCode = 1;
    }
  }
}

main();
