import fs from 'node:fs/promises';
import path from 'node:path';
import { BusinessVertical } from '@instasite/shared';
import sharp from 'sharp';

export const VERTICALS: BusinessVertical[] = [
  'beauty-clinic',
  'dental',
  'pharmacy',
  'retail-shop',
  'cafe-restaurant',
  'technical-service',
  'academy',
  'corporate',
];

export async function buildReferenceBoards(baseDir?: string) {
  const targetDir = baseDir || path.resolve(process.cwd(), 'storage/reference-boards');
  await fs.mkdir(targetDir, { recursive: true });

  for (const vertical of VERTICALS) {
    const vDir = path.join(targetDir, vertical);
    await fs.mkdir(vDir, { recursive: true });

    const manifestPath = path.join(vDir, 'manifest.json');
    const manifest = {
      vertical,
      updatedAt: new Date().toISOString(),
      recommendedPalettes: ['wine-gold', 'navy-silver', 'emerald-cream'],
      layoutInspirations: ['split-arch', 'bento-grid', 'masonry'],
    };
    await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf-8');

    // Create reference hero visual
    const svg = `
      <svg width="800" height="600" viewBox="0 0 800 600" xmlns="http://www.w3.org/2000/svg">
        <rect width="100%" height="100%" fill="#111827" />
        <text x="50%" y="45%" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="32" fill="#F3F4F6">
          REFERENCE BOARD: ${vertical.toUpperCase()}
        </text>
        <text x="50%" y="55%" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#9CA3AF">
          Curated Design Inspiration for High-Tier AI Generation
        </text>
      </svg>
    `;
    await sharp(Buffer.from(svg)).webp({ quality: 80 }).toFile(path.join(vDir, 'board.webp'));
  }

  console.log(`Reference boards successfully built for all ${VERTICALS.length} verticals in ${targetDir}`);
}

if (process.argv[1]?.includes('reference-crawler')) {
  buildReferenceBoards().catch(console.error);
}
