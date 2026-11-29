import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  async rewrites() {
    return {
      beforeFiles: [{ source: '/storage/sites/:handle/assets/:file', destination: '/api/site-assets/:handle/:file' }],
      afterFiles: [],
      fallback: [],
    };
  },
  // Allow images from /storage for Next.js <Image> if ever needed
  images: {
    remotePatterns: [],
    unoptimized: true,
  },
};

export default nextConfig;
