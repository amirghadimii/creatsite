export interface CatalogItem {
  id: string;
  title: string;
  description: string;
  price: number | null;
  category: string;
  badge?: string;
  image?: string;
}

export interface SiteData {
  id: string;
  handle: string;
  title: string;
  bio: string;
  about?: string;
  logo?: string;
  publicUrl?: string;
  template?: 'editorial' | 'minimal' | 'catalog';
  sections?: { hero: boolean; menu: boolean; contact: boolean; about: boolean };
  domain: string;
  address: string;
  phone: string;
  themeColor: string; // #0E7A5F, #BA1A1A, #814400, #0F2B38
  paletteKey: 'emerald' | 'crimson' | 'ochre' | 'navy';
  isSample: boolean;
  createdAt: string;
  items: CatalogItem[];
}

export const CANONICAL_SAMPLE_DATA: SiteData = {
  id: 'canonical-cafe-nemooneh',
  handle: 'cafe_nemooneh',
  title: 'کافه نمونه',
  bio: 'فضایی آرام برای کار، مطالعه و گپ‌وگفت‌های دوستانه در قلب تهران. سرو انواع قهوه دمی و دسر تازه روز.',
  domain: 'cafe-nemooneh.pwacreat.ir',
  address: 'تهران، خیابان کریمخان، خیابان سنایی، پلاک ۱۲',
  phone: '۰۲۱-۸۸۸۸۴۳۲۱',
  themeColor: '#0E7A5F',
  paletteKey: 'emerald',
  isSample: true,
  createdAt: new Date().toISOString(),
  items: [
    {
      id: 'item-1',
      title: 'اسپرسو دوپیو (نمونه نمایشی)',
      description: '۱۰۰٪ عربیکا با طعم‌یاد کارامل و مرکبات',
      price: 65000,
      category: 'نوشیدنی گرم',
      badge: 'نمونه نمایشی',
    },
    {
      id: 'item-2',
      title: 'کولد برو (نمونه نمایشی)',
      description: 'دم‌آوری سرد ۱۶ ساعته با عصاره‌گیری ویژه',
      price: 85000,
      category: 'نوشیدنی سرد',
      badge: 'نمونه نمایشی',
    },
    {
      id: 'item-3',
      title: 'چیزکیک سن سباستین (نمونه نمایشی)',
      description: 'پخت روزانه با پنیر مرغوب و سس شکلات تلخ بلژیکی',
      price: 120000,
      category: 'کیک و دسر',
      badge: 'نمونه نمایشی',
    },
  ],
};

export const STUDIO_PALETTES = [
  { key: 'emerald', hex: '#0E7A5F', name: 'زمردی ادیتوریال' },
  { key: 'crimson', hex: '#BA1A1A', name: 'یاقوتی کلاسیک' },
  { key: 'ochre', hex: '#814400', name: 'کهربایی گرم' },
  { key: 'navy', hex: '#0F2B38', name: 'سورمه‌ای عمیق' },
] as const;
