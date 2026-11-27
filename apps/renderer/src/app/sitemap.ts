import { MetadataRoute } from 'next';
import { headers } from 'next/headers';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const reqHeaders = await headers();
  const subdomain = reqHeaders.get('x-instasite-subdomain');
  const baseDomain = process.env.BASE_DOMAIN || 'pwacreat.ir';
  const domain = subdomain ? `${subdomain}.${baseDomain}` : baseDomain;

  return [
    {
      url: `https://${domain}`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1.0,
    },
  ];
}
