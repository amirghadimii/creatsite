import { normalizePersianNumbers } from './persian-parser.js';

/**
 * Normalizes an Iranian mobile phone number into canonical `09xxxxxxxxx` format (11 digits).
 * Handles Persian/Arabic numerals, +98, 0098, 98 prefixes, spaces, hyphens, and parentheses.
 * Returns `null` if the input is not a valid Iranian mobile number.
 */
export function normalizeIranianMobile(input: string | null | undefined): string | null {
  if (!input || typeof input !== 'string') return null;

  // 1. Convert Persian and Arabic digits to English digits
  const converted = normalizePersianNumbers(input.trim());

  // 2. Remove all non-digit characters except leading '+'
  let cleaned = converted.replace(/[^\d+]/g, '');

  // 3. Normalize international and national prefixes to 09
  if (cleaned.startsWith('+98')) {
    cleaned = '0' + cleaned.slice(3);
  } else if (cleaned.startsWith('0098')) {
    cleaned = '0' + cleaned.slice(4);
  } else if (cleaned.startsWith('98') && cleaned.length === 12) {
    cleaned = '0' + cleaned.slice(2);
  } else if (cleaned.startsWith('9') && cleaned.length === 10) {
    cleaned = '0' + cleaned;
  }

  // 4. Strict Iranian mobile number check: starts with 09 followed by 9 digits (total 11 digits)
  // Iranian mobile operator prefixes: 090x, 091x, 092x, 093x, 099x (all match /^09\d{9}$/)
  if (/^09\d{9}$/.test(cleaned)) {
    return cleaned;
  }

  return null;
}

/**
 * Validates whether an input represents a valid Iranian mobile phone number.
 */
export function isValidIranianMobile(input: string | null | undefined): boolean {
  return normalizeIranianMobile(input) !== null;
}
