import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['better-sqlite3', 'sharp'],
  async rewrites() {
    return [{ source: '/storage/sites/:handle/assets/:file', destination: '/api/site-assets/:handle/:file' }];
  },
};

export default nextConfig;
