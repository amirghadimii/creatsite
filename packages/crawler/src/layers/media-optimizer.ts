import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

export interface OptimizedAsset {
  type: 'logo' | 'hero' | 'card' | 'gallery';
  fileName: string;
  localPath: string;
  publicUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
}

export class MediaOptimizer {
  private baseStorageDir: string;

  constructor(baseStorageDir?: string) {
    this.baseStorageDir = baseStorageDir || path.resolve(process.cwd(), 'storage/sites');
  }

  getAssetsDir(handle: string): string {
    const cleanHandle = handle.replace(/[^a-zA-Z0-9._-]/g, '').toLowerCase();
    return path.join(this.baseStorageDir, cleanHandle, 'assets');
  }

  async ensureStorageDir(handle: string): Promise<string> {
    const dir = this.getAssetsDir(handle);
    await fs.mkdir(dir, { recursive: true });
    return dir;
  }

  /**
   * تبدیل و ذخیره لوگوی پیج به فرمت WebP با حداکثر ابعاد 256x256
   */
  async optimizeLogo(handle: string, inputBufferOrPath: Buffer | string): Promise<OptimizedAsset> {
    const dir = await this.ensureStorageDir(handle);
    const fileName = 'logo.webp';
    const filePath = path.join(dir, fileName);

    const pipeline = sharp(inputBufferOrPath)
      .resize(256, 256, { fit: 'cover', position: 'center' })
      .webp({ quality: 85 });

    await pipeline.toFile(filePath);
    const meta = await sharp(filePath).metadata();
    const stat = await fs.stat(filePath);

    return {
      type: 'logo',
      fileName,
      localPath: filePath,
      publicUrl: `/storage/sites/${handle}/assets/${fileName}`,
      width: meta.width || 256,
      height: meta.height || 256,
      sizeBytes: stat.size,
    };
  }

  /**
   * بهینه‌سازی تصویر هیرو در ابعاد 1200w
   */
  async optimizeHero(handle: string, inputBufferOrPath: Buffer | string): Promise<OptimizedAsset> {
    const dir = await this.ensureStorageDir(handle);
    const fileName = 'hero.webp';
    const filePath = path.join(dir, fileName);

    const pipeline = sharp(inputBufferOrPath)
      .resize(1200, 900, { fit: 'cover', position: 'center' })
      .webp({ quality: 82 });

    await pipeline.toFile(filePath);
    const meta = await sharp(filePath).metadata();
    const stat = await fs.stat(filePath);

    return {
      type: 'hero',
      fileName,
      localPath: filePath,
      publicUrl: `/storage/sites/${handle}/assets/${fileName}`,
      width: meta.width || 1200,
      height: meta.height || 900,
      sizeBytes: stat.size,
    };
  }

  /**
   * بهینه‌سازی کارت‌های خدمات و گالری در ابعاد 600w
   */
  async optimizeCard(
    handle: string,
    inputBufferOrPath: Buffer | string,
    customName: string
  ): Promise<OptimizedAsset> {
    const dir = await this.ensureStorageDir(handle);
    const fileName = customName.endsWith('.webp') ? customName : `${customName}.webp`;
    const filePath = path.join(dir, fileName);

    const pipeline = sharp(inputBufferOrPath)
      .resize(600, 600, { fit: 'cover', position: 'center' })
      .webp({ quality: 80 });

    await pipeline.toFile(filePath);
    const meta = await sharp(filePath).metadata();
    const stat = await fs.stat(filePath);

    return {
      type: 'card',
      fileName,
      localPath: filePath,
      publicUrl: `/storage/sites/${handle}/assets/${fileName}`,
      width: meta.width || 600,
      height: meta.height || 600,
      sizeBytes: stat.size,
    };
  }

  /**
   * Optimizes a downloaded post or reel-cover image to WebP without upscaling.
   */
  async optimizePostImage(
    handle: string,
    inputBufferOrPath: Buffer | string,
    shortcodeOrName: string
  ): Promise<OptimizedAsset> {
    const cleanHandle = handle.replace(/[^a-zA-Z0-9._-]/g, '').toLowerCase();
    const safeName = shortcodeOrName.replace(/[^a-zA-Z0-9._-]/g, '');
    const dir = await this.ensureStorageDir(cleanHandle);
    const fileName = safeName.endsWith('.webp') ? safeName : `post-${safeName}.webp`;
    const filePath = path.join(dir, fileName);

    await sharp(inputBufferOrPath)
      .resize(800, 800, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toFile(filePath);

    const meta = await sharp(filePath).metadata();
    const stat = await fs.stat(filePath);

    return {
      type: 'gallery',
      fileName,
      localPath: filePath,
      publicUrl: `/storage/sites/${cleanHandle}/assets/${fileName}`,
      width: meta.width || 640,
      height: meta.height || 640,
      sizeBytes: stat.size,
    };
  }

  /**
   * تولید تصویر پیش‌فرض لوکال در صورت نبود دسترسی به اینستاگرام
   */
  async generatePlaceholderAsset(
    handle: string,
    type: 'logo' | 'hero' | 'card',
    customName?: string,
    label?: string
  ): Promise<OptimizedAsset> {
    const dir = await this.ensureStorageDir(handle);
    const fileName = customName || `${type}.webp`;
    const filePath = path.join(dir, fileName);

    const width = type === 'hero' ? 1200 : type === 'logo' ? 256 : 600;
    const height = type === 'hero' ? 900 : type === 'logo' ? 256 : 600;
    const bgColor = type === 'logo' ? '#0F2744' : '#1E293B';
    const text = label || (type === 'logo' ? `@${handle}` : `${handle} - تصویر سایت`);

    // Create high-quality SVG buffer and convert to WebP with Sharp
    const svg = `
      <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
        <rect width="100%" height="100%" fill="${bgColor}" />
        <circle cx="${width / 2}" cy="${height / 2}" r="${Math.min(width, height) * 0.35}" fill="rgba(255,255,255,0.06)" />
        <text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" font-family="sans-serif" font-weight="bold" font-size="${Math.floor(width * 0.05)}" fill="#ffffff">
          ${text}
        </text>
      </svg>
    `;

    await sharp(Buffer.from(svg)).webp({ quality: 85 }).toFile(filePath);
    const stat = await fs.stat(filePath);

    return {
      type,
      fileName,
      localPath: filePath,
      publicUrl: `/storage/sites/${handle}/assets/${fileName}`,
      width,
      height,
      sizeBytes: stat.size,
    };
  }
}
