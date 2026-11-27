import { SiteAddressItem } from './types.js';

/**
 * تبدیل تمامی ارقام فارسی و عربی به ارقام انگلیسی
 */
export function normalizePersianNumbers(text: string): string {
  if (!text) return '';
  const persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

  let result = text;
  for (let i = 0; i < 10; i++) {
    result = result.replaceAll(persianDigits[i], String(i));
    result = result.replaceAll(arabicDigits[i], String(i));
  }
  return result;
}

/**
 * استخراج شماره‌های موبایل ایران (فرمت 09xxxxxxxxx یا +989xxxxxxxxx)
 */
export function extractMobileNumbers(rawText: string): string[] {
  if (!rawText) return [];
  const normalized = normalizePersianNumbers(rawText);
  // حذف کاراکترهای جداکننده غیرضروری مانند خط تیره، فاصله و پرانتز میان ارقام
  const cleaned = normalized.replace(/(?<=\d)[\s\-–—()]+(?=\d)/g, '');

  const regex = /(?:\+?98|0098|0)?(9\d{9})/g;
  const matches: string[] = [];
  let match: RegExpExecArray | null;

  while ((match = regex.exec(cleaned)) !== null) {
    const standardMobile = `0${match[1]}`;
    if (!matches.includes(standardMobile)) {
      matches.push(standardMobile);
    }
  }

  return matches;
}

/**
 * استخراج شماره تلفن‌های ثابت با پیش‌شماره‌های شهرهای ایران (مانند 021، 031، 051 و...)
 */
export function extractLandlineNumbers(rawText: string): string[] {
  if (!rawText) return [];
  const normalized = normalizePersianNumbers(rawText);
  const cleaned = normalized.replace(/(?<=\d)[\s\-–—()]+(?=\d)/g, '');

  // تلفن ثابت ایران: ۰ + کد استان (۲ یا ۳ رقمی) + شماره ۷ یا ۸ رقمی (مجموعاً ۱۱ رقم با احتساب صفر)
  const regex = /(?:^|[^\d])(0[1-8]\d{1,2}\d{7,8})(?=[^\d]|$)/g;
  const matches: string[] = [];
  let match: RegExpExecArray | null;

  while ((match = regex.exec(cleaned)) !== null) {
    const landline = match[1];
    // مطمئن می‌شویم شماره موبایل 09 نیست
    if (!landline.startsWith('09') && !matches.includes(landline)) {
      matches.push(landline);
    }
  }

  return matches;
}

/**
 * استخراج لینک یا شماره واتساپ از متن بایو یا لینک‌های مرتبط
 */
export function extractWhatsAppLink(rawText: string): string | null {
  if (!rawText) return null;
  const normalized = normalizePersianNumbers(rawText);

  // جستجوی لینک مستقیم wa.me یا api.whatsapp.com
  const waLinkMatch = normalized.match(/(?:https?:\/\/)?(?:wa\.me|api\.whatsapp\.com\/send\?phone=)(\+?\d+)/i);
  if (waLinkMatch && waLinkMatch[1]) {
    const rawDigits = waLinkMatch[1].replace(/\D/g, '');
    const cleanNumber = rawDigits.startsWith('98') ? rawDigits : `98${rawDigits.replace(/^0/, '')}`;
    return `https://wa.me/${cleanNumber}`;
  }

  // جستجوی کلمات کلیدی مانند واتساپ، whatsapp همراه با شماره
  const waKeywordMatch = normalized.match(/(?:واتساپ|واتس‌اپ|whatsapp)[\s:：\-–—]*(\+?\d[\d\s\-–—]{8,15}\d)/i);
  if (waKeywordMatch && waKeywordMatch[1]) {
    const mobiles = extractMobileNumbers(waKeywordMatch[1]);
    if (mobiles.length > 0) {
      return `https://wa.me/98${mobiles[0].substring(1)}`;
    }
  }

  // اگر شماره موبایل وجود دارد به عنوان فال‌بک اولین موبایل را برای واتساپ آماده می‌کنیم
  const mobiles = extractMobileNumbers(rawText);
  if (mobiles.length > 0) {
    return `https://wa.me/98${mobiles[0].substring(1)}`;
  }

  return null;
}

/**
 * استخراج و نرمال‌سازی آدرس‌های فیزیکی از متن بایو یا کپشن‌ها
 */
export function extractAddresses(rawText: string): SiteAddressItem[] {
  if (!rawText) return [];
  const normalized = normalizePersianNumbers(rawText);
  const lines = normalized.split(/\r?\n|؛|\|/);
  const addresses: SiteAddressItem[] = [];

  const addressKeywords = [
    'تهران', 'خیابان', 'خ.', 'بلوار', 'میدان', 'کوچه', 'بن‌بست', 'پلاک', 'طبقه', 'واحد',
    'شعبه', 'آدرس', 'ادرس', 'اصفهان', 'شیراز', 'مشهد', 'تبریز', 'کرج', 'اهواز', 'قم', 'رشت'
  ];

  let branchCounter = 1;
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    // شمارش تعداد کلمات کلیدی آدرس در خط
    const matchCount = addressKeywords.filter(keyword => trimmed.includes(keyword)).length;
    if (matchCount >= 2 || (matchCount >= 1 && (trimmed.includes('پلاک') || trimmed.includes('طبقه') || trimmed.includes('آدرس')))) {
      // پاکسازی کلمات اضافه از ابتدای آدرس
      const cleanedText = trimmed.replace(/^(آدرس|ادرس|نشانی|محل|موقعیت)[\s:：\-–—]*/i, '').trim();
      
      let branchName = 'شعبه اصلی';
      const branchMatch = cleanedText.match(/شعبه\s+([^\s،,]+)/);
      if (branchMatch && branchMatch[1]) {
        branchName = `شعبه ${branchMatch[1]}`;
      } else if (addresses.length > 0) {
        branchCounter++;
        branchName = `شعبه ${branchCounter}`;
      }

      addresses.push({
        branch: branchName,
        text: cleanedText,
      });
    }
  }

  return addresses;
}

export interface ParsedBioResult {
  mobiles: string[];
  landlines: string[];
  allPhones: string[];
  whatsapp: string | null;
  addresses: SiteAddressItem[];
  cleanedBio: string;
}

/**
 * پارس کامل بایوی اینستاگرام و استخراج تمام داده‌های ارتباطی
 */
export function parseInstagramBio(bio: string, captions: string[] = []): ParsedBioResult {
  const allText = [bio, ...captions].join('\n');
  const mobiles = extractMobileNumbers(allText);
  const landlines = extractLandlineNumbers(allText);
  const allPhones = [...new Set([...mobiles, ...landlines])];
  const whatsapp = extractWhatsAppLink(allText);
  const addresses = extractAddresses(allText);

  // حذف خطوط حاوی شماره تلفن خالص یا آدرس از بایو برای بدست آوردن یک بایوی تمیز و روان
  const bioLines = bio.split(/\r?\n/);
  const cleanBioLines = bioLines.filter(line => {
    const trimmed = line.trim();
    if (!trimmed) return false;
    // اگر فقط شماره تلفن یا کلمه تماس است حذف شود
    if (/^(?:تلفن|تماس|واتساپ|شماره)[\s:：\-–—]*[\d\s\-–—+]+$/i.test(normalizePersianNumbers(trimmed))) {
      return false;
    }
    return true;
  });

  return {
    mobiles,
    landlines,
    allPhones,
    whatsapp,
    addresses,
    cleanedBio: cleanBioLines.join('\n').trim(),
  };
}

/**
 * تبدیل ارقام انگلیسی به ارقام فارسی به همراه فرمت‌بندی اعداد (جداکننده هزارگان)
 */
export function toPersianDigits(input: number | string | null | undefined): string {
  if (input === null || input === undefined) return '';
  const str = typeof input === 'number' ? input.toLocaleString('en-US') : String(input);
  const persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  return str.replace(/\d/g, (d) => persianDigits[Number(d)]).replace(/,/g, '٬');
}

