import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { SiteProjectConfig } from '@instasite/shared';
import { SiteRenderer } from './SiteRenderer.js';

export const mockDoctorJabbariConfig: SiteProjectConfig = {
  projectId: 'proj_doctor_jabbari_001',
  tier: 'fast',
  business: {
    handle: 'doctor.jabbari',
    vertical: 'beauty-clinic',
    name: 'کلینیک تخصصی دکتر علیرضا جباری',
    tagline: 'خدمات تخصصی پوست، مو و زیبایی با جدیدترین تکنولوژی‌های روز',
    brandTone: 'پزشکی و لوکس',
    logo: '/storage/sites/doctor.jabbari/assets/logo.webp',
    heroImage: '/storage/sites/doctor.jabbari/assets/hero.webp',
    phones: ['09123456789', '02122003344'],
    whatsapp: 'https://wa.me/989123456789',
    socials: {
      instagram: 'doctor.jabbari',
      telegram: null,
    },
    addresses: [
      {
        branch: 'شعبه جردن',
        text: 'تهران، بلوار نلسون ماندلا (جردن)، خیابان تندیس، پلاک ۱۲، طبقه ۳',
      },
      {
        branch: 'شعبه سعادت‌آباد',
        text: 'تهران، میدان کاج، خیابان سرو شرقی، پلاک ۲۵، واحد ۴',
      },
    ],
    services: [
      {
        id: 'srv-1',
        title: 'جوانسازی و لیفت صورت',
        description: 'تحریک کلاژن‌سازی و رفع افتادگی پوست با مدرن‌ترین دستگاه‌ها',
        image: '/storage/sites/doctor.jabbari/assets/service-1.webp',
      },
      {
        id: 'srv-2',
        title: 'کاشت مو و ابرو طبیعی',
        description: 'بالاترین تراکم کاشت با خط رویش کاملاً طبیعی و ماندگار',
        image: '/storage/sites/doctor.jabbari/assets/service-2.webp',
      },
      {
        id: 'srv-3',
        title: 'لیزر موهای زائد',
        description: 'دستگاه الکساندرایت با سیستم خنک‌کننده قوی بدون درد',
        image: '/storage/sites/doctor.jabbari/assets/service-3.webp',
      },
    ],
    gallery: [
      '/storage/sites/doctor.jabbari/assets/gallery-1.webp',
      '/storage/sites/doctor.jabbari/assets/gallery-2.webp',
      '/storage/sites/doctor.jabbari/assets/gallery-3.webp',
    ],
    faqs: [
      {
        question: 'آیا جلسات مشاوره پوست و مو رایگان است؟',
        answer: 'بله، مشاوره اولیه و ارزیابی شرایط پوستی مراجعین با هماهنگی قبلی انجام می‌شود.',
      },
      {
        question: 'فاصله جلسات لیزر چقدر است؟',
        answer: 'معمولاً فواصل بین جلسات بین ۴ تا ۶ هفته بسته به تیپ پوستی تنظیم می‌شود.',
      },
    ],
  },
  design: {
    template: 'classic',
    paletteId: 'wine-gold',
    tokens: {
      '--color-primary': '#720938',
      '--color-secondary': '#C9A84E',
      '--color-bg': '#FDFBF7',
      '--color-surface': '#FFFFFF',
      '--color-text': '#1F1A1C',
    },
    customLayoutSpec: null,
  },
  sectionsOrder: [
    { key: 'hero', enabled: true },
    { key: 'services', enabled: true },
    { key: 'gallery', enabled: true },
    { key: 'steps', enabled: true },
    { key: 'testimonials', enabled: true },
    { key: 'faq', enabled: true },
    { key: 'booking', enabled: true },
    { key: 'contact', enabled: true },
  ],
  studioMeta: {
    aiEditsUsed: 0,
    aiEditsLimit: 3,
    showAppwebinoBadge: true,
  },
  publish: {
    mode: 'subdomain',
    subdomain: 'doctorjabbari',
    customDomain: null,
    ownerPhone: '09123456789',
    consentAcceptedAt: '2026-11-22T17:00:00Z',
    status: 'live',
  },
};

describe('Site Templates SSR & Rendering Tests', () => {
  it('should render ClassicTemplate without errors', () => {
    const config = { ...mockDoctorJabbariConfig, design: { ...mockDoctorJabbariConfig.design, template: 'classic' as const } };
    const html = renderToString(<SiteRenderer config={config} />);

    assert.ok(html.includes('کلینیک تخصصی دکتر علیرضا جباری'));
    assert.ok(html.includes('جوانسازی و لیفت صورت'));
    assert.ok(html.includes('dir="rtl"'));
    assert.ok(html.includes('lang="fa"'));
    assert.ok(html.includes('--color-primary:#720938'));
    assert.ok(!html.includes('تضمینی'), 'Brand copy violation: word تضمینی must NOT appear in output');
    assert.ok(!html.includes('cdninstagram.com'), 'Network isolation violation: cdninstagram.com must NOT appear');
  });

  it('should render ModernTemplate without errors', () => {
    const config = { ...mockDoctorJabbariConfig, design: { ...mockDoctorJabbariConfig.design, template: 'modern' as const } };
    const html = renderToString(<SiteRenderer config={config} />);

    assert.ok(html.includes('کلینیک تخصصی دکتر علیرضا جباری'));
    assert.ok(html.includes('dir="rtl"'));
    assert.ok(!html.includes('تضمینی'));
    assert.ok(!html.includes('cdninstagram.com'));
  });

  it('should render MinimalTemplate without errors', () => {
    const config = { ...mockDoctorJabbariConfig, design: { ...mockDoctorJabbariConfig.design, template: 'minimal' as const } };
    const html = renderToString(<SiteRenderer config={config} />);

    assert.ok(html.includes('کلینیک تخصصی دکتر علیرضا جباری'));
    assert.ok(html.includes('dir="rtl"'));
    assert.ok(!html.includes('تضمینی'));
    assert.ok(!html.includes('cdninstagram.com'));
  });

  it('should render CustomTemplate with customLayoutSpec without errors', () => {
    const config = {
      ...mockDoctorJabbariConfig,
      tier: 'custom' as const,
      design: {
        ...mockDoctorJabbariConfig.design,
        template: 'custom' as const,
        customLayoutSpec: {
          heroVariant: 'split-arch' as const,
          servicesVariant: 'bento-grid' as const,
          galleryVariant: 'masonry' as const,
          customCssRules: '.instasite-root { --custom-accent: #9333ea; }',
        },
      },
    };
    const html = renderToString(<SiteRenderer config={config} />);

    assert.ok(html.includes('--custom-accent: #9333ea'));
    assert.ok(html.includes('کلینیک تخصصی دکتر علیرضا جباری'));
  });
});
