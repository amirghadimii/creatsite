import { InstagramCrawlPipeline } from '../dist/index.js';
import fs from 'node:fs/promises';

const pipeline = new InstagramCrawlPipeline();
console.log('Running full crawl + mapper for @appwebino...\n');
const result = await pipeline.run({ handle: '@appwebino' });
const sc = result.siteConfig;

console.log('=== site-config summary ===');
console.log('title (business.name):', sc.config.business.name);
console.log('biography (cleanedBio):', sc.summary.biography);
console.log('serviceCount:', sc.summary.serviceCount);
console.log('galleryCount:', sc.summary.galleryCount);
console.log('phonesFound:', sc.summary.phonesFound);
console.log('hasWhatsapp:', sc.summary.hasWhatsapp);
console.log('externalUrl:', sc.summary.externalUrl);
console.log('highlightCount:', sc.summary.highlightCount);
console.log('postCount:', sc.summary.postCount);
console.log('isDemo:', sc.isDemo);
console.log('fetchedAt:', sc.fetchedAt);
console.log('projectId:', sc.config.projectId);

console.log('\n=== services (title + image) ===');
for (const svc of sc.config.business.services) {
  console.log(` - [${svc.id}] "${svc.title}" -> ${svc.image}`);
}

console.log('\n=== gallery URLs (first 3) ===');
for (const url of sc.config.business.gallery.slice(0, 3)) {
  console.log(` - ${url}`);
}

console.log('\n=== CDN leak check ===');
const serialized = JSON.stringify(sc.config);
const hasCdn = serialized.includes('cdninstagram') || serialized.includes('scontent-');
console.log('cdninstagram URLs in config:', hasCdn ? 'FAIL — LEAK FOUND' : 'PASS — none');

const configPath = new URL('../storage/sites/appwebino/site-config.json', import.meta.url);
const saved = await fs.readFile(configPath, 'utf8');
console.log('\nsite-config.json saved — bytes:', saved.length);
const parsed = JSON.parse(saved);
console.log('Parsed isDemo:', parsed.isDemo);
console.log('Parsed sourceHandle:', parsed.sourceHandle);
