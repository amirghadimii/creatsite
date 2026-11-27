export interface ColorPaletteTokens {
  '--color-primary': string;
  '--color-secondary': string;
  '--color-bg': string;
  '--color-surface': string;
  '--color-text': string;
}

export interface ColorPalette {
  id: string;
  nameFa: string;
  category: string;
  tokens: ColorPaletteTokens;
  suitableVerticals: string[];
}

export const PRESET_PALETTES: Record<string, ColorPalette> = {
  'wine-gold': {
    id: 'wine-gold',
    nameFa: 'شرابی و طلایی سلطنتی',
    category: 'لوکس و زیبایی',
    suitableVerticals: ['beauty-clinic', 'retail-shop', 'corporate'],
    tokens: {
      '--color-primary': '#720938',
      '--color-secondary': '#C9A84E',
      '--color-bg': '#FDFBF7',
      '--color-surface': '#FFFFFF',
      '--color-text': '#1F1A1C',
    },
  },
  'emerald-cream': {
    id: 'emerald-cream',
    nameFa: 'زمردی و کرم ارگانیک',
    category: 'سلامت و طبیعی',
    suitableVerticals: ['pharmacy', 'dental', 'cafe-restaurant'],
    tokens: {
      '--color-primary': '#064E3B',
      '--color-secondary': '#10B981',
      '--color-bg': '#F6F9F7',
      '--color-surface': '#FFFFFF',
      '--color-text': '#132A22',
    },
  },
  'navy-silver': {
    id: 'navy-silver',
    nameFa: 'سرمه‌ای و نقره‌ای مدرن',
    category: 'تخصصی و شرکتی',
    suitableVerticals: ['dental', 'corporate', 'technical-service', 'academy'],
    tokens: {
      '--color-primary': '#0F2744',
      '--color-secondary': '#3B82F6',
      '--color-bg': '#F8FAFC',
      '--color-surface': '#FFFFFF',
      '--color-text': '#0F172A',
    },
  },
  'terracotta-sand': {
    id: 'terracotta-sand',
    nameFa: 'تراکوتا و شنی گرم',
    category: 'کافه، هنر و پوشاک',
    suitableVerticals: ['cafe-restaurant', 'retail-shop', 'academy'],
    tokens: {
      '--color-primary': '#C2410C',
      '--color-secondary': '#D97706',
      '--color-bg': '#FFFBEB',
      '--color-surface': '#FFFFFF',
      '--color-text': '#292524',
    },
  },
  'obsidian-amber': {
    id: 'obsidian-amber',
    nameFa: 'آبسیدین و کهربایی تیره',
    category: 'دارک‌مود و پریمیوم',
    suitableVerticals: ['beauty-clinic', 'corporate', 'technical-service'],
    tokens: {
      '--color-primary': '#F59E0B',
      '--color-secondary': '#FBBF24',
      '--color-bg': '#0B0F17',
      '--color-surface': '#151D2A',
      '--color-text': '#F8FAFC',
    },
  },
  'teal-white': {
    id: 'teal-white',
    nameFa: 'کله‌غازی و سفید تمیز',
    category: 'پزشکی و نوآوری',
    suitableVerticals: ['dental', 'pharmacy', 'beauty-clinic', 'academy'],
    tokens: {
      '--color-primary': '#0D9488',
      '--color-secondary': '#14B8A6',
      '--color-bg': '#F0FDFA',
      '--color-surface': '#FFFFFF',
      '--color-text': '#134E4A',
    },
  },
};

/**
 * تبدیل کد رنگ هگز (#RRGGBB) به مقادیر عددی RGB
 */
export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return { r, g, b };
  }
  if (clean.length === 6) {
    const r = parseInt(clean.substring(0, 2), 16);
    const g = parseInt(clean.substring(2, 4), 16);
    const b = parseInt(clean.substring(4, 6), 16);
    return { r, g, b };
  }
  return null;
}

/**
 * محاسبه درخشندگی نسبی (Relative Luminance) طبق استاندارد WCAG 2.1
 */
export function getRelativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;

  const [rs, gs, bs] = [rgb.r / 255, rgb.g / 255, rgb.b / 255].map(val => {
    return val <= 0.03928 ? val / 12.92 : Math.pow((val + 0.055) / 1.055, 2.4);
  });

  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

/**
 * محاسبه نسبت کنتراست (Contrast Ratio) بین دو رنگ طبق WCAG 2.1
 * خروجی عددی بین ۱ تا ۲۱ است (مثلاً 4.5 برای AA و 7.0 برای AAA متن نرمال)
 */
export function calculateContrastRatio(foregroundHex: string, backgroundHex: string): number {
  const lum1 = getRelativeLuminance(foregroundHex);
  const lum2 = getRelativeLuminance(backgroundHex);

  const lighter = Math.max(lum1, lum2);
  const darker = Math.min(lum1, lum2);

  const ratio = (lighter + 0.05) / (darker + 0.05);
  return Number(ratio.toFixed(2));
}

/**
 * اعتبارسنجی انطباق با استاندارد WCAG AA (حداقل کنتراست ۴.۵:۱ برای متن معمولی و ۳:۱ برای متن درشت)
 */
export function isWcagCompliant(
  foregroundHex: string,
  backgroundHex: string,
  level: 'AA' | 'AAA' = 'AA',
  isLargeText = false
): boolean {
  const ratio = calculateContrastRatio(foregroundHex, backgroundHex);
  if (level === 'AAA') {
    return isLargeText ? ratio >= 4.5 : ratio >= 7.0;
  }
  return isLargeText ? ratio >= 3.0 : ratio >= 4.5;
}
