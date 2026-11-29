import React from 'react';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getSiteConfig } from '../lib/config-loader';
import { ClientSiteRenderer } from '../components/ClientSiteRenderer';
import './globals.css';

const BASE_DOMAIN = process.env.BASE_DOMAIN || 'pwacreat.ir';

/**
 * Extract the subdomain/slug from x-instasite-subdomain header (set by middleware).
 * Falls back to query param ?subdomain= for local dev.
 */
async function getSubdomainSlug(): Promise<string> {
  const reqHeaders = await headers();
  return reqHeaders.get('x-instasite-subdomain') || '';
}

export async function generateMetadata(): Promise<Metadata> {
  const slug = await getSubdomainSlug();
  const loaded = slug ? await getSiteConfig(slug) : null;

  if (loaded?.config.publish.status !== 'live') {
    return { title: '404 — صفحه یافت نشد' };
  }

  const { config } = loaded;
  const siteUrl = `https://${slug}.${BASE_DOMAIN}`;

  return {
    title: `${config.business.name} | وب‌سایت رسمی`,
    description: config.business.tagline || config.business.about || '',
    metadataBase: new URL(siteUrl),
    alternates: { canonical: siteUrl },
    openGraph: {
      title: `${config.business.name} | وب‌سایت رسمی`,
      description: config.business.tagline || config.business.about || '',
      url: siteUrl,
      siteName: config.business.name,
      locale: 'fa_IR',
      type: 'website',
      images: config.business.heroImage
        ? [
            {
              url: new URL(config.business.heroImage, siteUrl).href,
              width: 1200,
              height: 900,
              alt: config.business.name,
            },
          ]
        : [],
    },
  };
}

export default async function SubdomainHomePage() {
  const slug = await getSubdomainSlug();

  if (!slug) {
    notFound();
  }

  const loaded = await getSiteConfig(slug);

  if (loaded?.config.publish.status !== 'live') {
    notFound();
  }

  const { config } = loaded;
  const siteUrl = `https://${slug}.${BASE_DOMAIN}`;

  // LocalBusiness JSON-LD: populated ONLY from real config fields — no invented values
  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: config.business.name,
    url: siteUrl,
  };

  if (config.business.tagline) {
    jsonLd.description = config.business.tagline;
  } else if (config.business.about) {
    jsonLd.description = config.business.about;
  }

  if (config.business.heroImage) {
    jsonLd.image = `${siteUrl}${config.business.heroImage}`;
  }

  if (config.business.phones.length > 0) {
    jsonLd.telephone = config.business.phones[0];
  }

  if (config.business.addresses.length > 0) {
    jsonLd.address = {
      '@type': 'PostalAddress',
      streetAddress: config.business.addresses[0].text,
      addressCountry: 'IR',
    };
  }

  return (
    <div dir="rtl" lang="fa" className="w-full min-h-screen">
      {/* Schema.org LocalBusiness JSON-LD — only real config fields */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      <ClientSiteRenderer config={config} />
    </div>
  );
}
