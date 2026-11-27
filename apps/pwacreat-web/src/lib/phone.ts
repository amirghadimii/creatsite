/**
 * تبدیل ارقام فارسی و عربی به ارقام انگلیسی
 */
export function normalizePersianNumbers(input: string): string {
  if (!input || typeof input !== 'string') return '';
  const persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

  let result = input;
  for (let i = 0; i < 10; i++) {
    result = result
      .replace(new RegExp(persianDigits[i], 'g'), String(i))
      .replace(new RegExp(arabicDigits[i], 'g'), String(i));
  }
  return result;
}

/**
 * نرمال‌سازی شماره موبایل ایران به فرمت استاندارد ۰۹ (۱۱ رقمی)
 * منطبق با تسک ۵.۱: پشتیبانی از ارقام فارسی/عربی، پیشوندهای +98, 0098, 98 و فاصله/خط تیره
 */
export function normalizeIranianMobile(input: string | null | undefined): string | null {
  if (!input || typeof input !== 'string') return null;

  // ۱. تبدیل ارقام فارسی و عربی به انگلیسی
  const converted = normalizePersianNumbers(input.trim());

  // ۲. حذف کاراکترهای غیرعددی به جز علامت + در ابتدای رشته
  let cleaned = converted.replace(/[^\d+]/g, '');

  // ۳. تبدیل پیشوندهای بین‌المللی و ملی به 09
  if (cleaned.startsWith('+98')) {
    cleaned = '0' + cleaned.slice(3);
  } else if (cleaned.startsWith('0098')) {
    cleaned = '0' + cleaned.slice(4);
  } else if (cleaned.startsWith('98') && cleaned.length === 12) {
    cleaned = '0' + cleaned.slice(2);
  } else if (cleaned.startsWith('9') && cleaned.length === 10) {
    cleaned = '0' + cleaned;
  }

  // ۴. اعتبارسنجی دقیق شماره موبایل ایران: شروع با 09 و دقیقا ۱۱ رقم
  if (/^09\d{9}$/.test(cleaned)) {
    return cleaned;
  }

  return null;
}

/**
 * اعتبارسنجی معتبر بودن شماره موبایل ایران
 */
export function isValidIranianMobile(input: string | null | undefined): boolean {
  return normalizeIranianMobile(input) !== null;
}
