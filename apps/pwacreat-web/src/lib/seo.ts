/**
 * ابزار تولید متادیتا و اسکیما منطبق بر اصول SEO و Generative Engine Optimization (GEO)
 */

export interface BusinessNapData {
  name: string;
  telephone: string;
  address: string;
  url: string;
  isSample: boolean;
}

/**
 * تولید اسکیمای JSON-LD LocalBusiness فقط و فقط در صورتی که دیتای واقعی باشد.
 * طبق قوانین سخت‌گیرانه پروژه، اطلاعات نمونه نمایشی (Sample Data) هرگز نباید
 * وارد اسکیمای موتورهای جستجو شوند.
 */
export function getLocalBusinessJsonLd(business: BusinessNapData): string | null {
  if (business.isSample) {
    // اطلاعات نمونه هرگز نباید به عنوان کسب‌وکار واقعی ایندکس شوند
    return null;
  }

  if (!business.name || !business.address || !business.telephone) {
    return null;
  }

  const schema = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: business.name,
    telephone: business.telephone,
    url: business.url,
    address: {
      '@type': 'PostalAddress',
      streetAddress: business.address,
      addressCountry: 'IR',
    },
  };

  return JSON.stringify(schema);
}

/**
 * بروزرسانی داینامیک متادیتا در سند HTML
 */
export function updateDocumentSeo(title: string, description: string) {
  document.title = title;

  const descMeta = document.querySelector('meta[name="description"]');
  if (descMeta) {
    descMeta.setAttribute('content', description);
  }

  const ogTitle = document.querySelector('meta[property="og:title"]');
  if (ogTitle) {
    ogTitle.setAttribute('content', title);
  }

  const ogDesc = document.querySelector('meta[property="og:description"]');
  if (ogDesc) {
    ogDesc.setAttribute('content', description);
  }
}
