#!/usr/bin/env node
import { publishSite } from './publisher.js';

async function main() {
  const args = process.argv.slice(2);
  const handle = args[0] || 'appwebino';

  console.log(`[publish-cli] Publishing site for handle: "${handle}"...`);

  try {
    const result = await publishSite(handle);
    console.log(`[publish-cli] Successfully published "${result.handle}"!`);
    console.log(`[publish-cli] Slug: ${result.slug}`);
    console.log(`[publish-cli] Public URL: ${result.publicUrl}`);
    console.log(`[publish-cli] Published Directory: ${result.publishedDir}`);
    console.log(`[publish-cli] Generated Files:`);
    for (const f of result.files) {
      console.log(`  - ${f}`);
    }
  } catch (err: any) {
    console.error(`[publish-cli] Publishing failed:`, err.message);
    process.exit(1);
  }
}

main();
