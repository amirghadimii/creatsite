import { MetadataRoute } from 'next';
import { headers } from 'next/headers';

export default async function robots(): Promise<MetadataRoute.Robots> {
  const reqHeaders = await headers();
  const subdomain = reqHeaders.get('x-instasite-subdomain');
  const baseDomain = process.env.BASE_DOMAIN || 'pwacreat.ir';
  const domain = subdomain ? `${subdomain}.${baseDomain}` : baseDomain;

  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/private/'],
    },
    sitemap: `https://${domain}/sitemap.xml`,
  };
}
