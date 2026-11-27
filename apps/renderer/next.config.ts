import type { NextConfig } from 'next';
import path from 'node:path';

const nextConfig: NextConfig = {
  // Serve local storage files (WebP assets) at /storage/sites/...
  // The monorepo root storage/ directory is two levels up from apps/renderer/
  async rewrites() {
    return [
      {
        source: '/storage/:path*',
        destination: '/api/storage/:path*',
      },
    ];
  },
  // Allow images from /storage for Next.js <Image> if ever needed
  images: {
    remotePatterns: [],
    unoptimized: true,
  },
};

export default nextConfig;
