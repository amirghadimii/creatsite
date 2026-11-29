import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * تبدیل ارقام انگلیسی به فارسی
 */
export function toPersianDigits(input: string | number): string {
  if (input === undefined || input === null) return '';
  const str = String(input);
  const persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  return str.replace(/[0-9]/g, (w) => persianDigits[parseInt(w, 10)]);
}

/**
 * فرمت مبلغ تومان با ارقام فارسی
 */
export function formatToman(amount: number): string {
  const formatted = new Intl.NumberFormat('fa-IR').format(amount);
  return `${formatted} تومان`;
}

/**
 * تمیزکاری نام کاربری اینستاگرام
 */
export function cleanHandle(input: string): string {
  if (!input) return '';
  return input
    .trim()
    .replace(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\//i, '')
    .replace(/^@+/, '')
    .split(/[?#]/, 1)[0]
    .replace(/\/+$/, '')
    .toLowerCase();
}

/**
 * اعتبارسنجی فرمت آیدی اینستاگرام
 */
export function isValidInstagramHandle(handle: string): boolean {
  if (!handle) return false;
  // اینستاگرام: ۱ تا ۳۰ کاراکتر، حروف انگلیسی، اعداد، نقطه و زیرخط
  const regex = /^(?!.*\.\.)[a-zA-Z0-9._]{1,30}$/;
  return regex.test(handle) && !handle.startsWith('.') && !handle.endsWith('.');
}

/**
 * تاریخ جلالی امروز به فارسی
 */
export function getTodayJalaliString(): string {
  try {
    const today = new Date();
    const formatter = new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    return formatter.format(today);
  } catch {
    return 'امروز';
  }
}

/**
 * تبدیل تاریخ میلادی ISO به تاریخ جلالی فارسی
 */
export function formatJalaliDate(isoDate?: string): string {
  if (!isoDate) return getTodayJalaliString();
  try {
    const d = new Date(isoDate);
    if (isNaN(d.getTime())) return getTodayJalaliString();
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(d);
  } catch {
    return getTodayJalaliString();
  }
}

export {
  normalizePersianNumbers,
  normalizeIranianMobile,
  isValidIranianMobile,
} from './phone';

