import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  normalizeIranianMobile,
  isValidIranianMobile,
  normalizePersianNumbers,
} from '../lib/phone';

describe('Iranian Mobile Normalization & Validation in pwacreat-web (Task 5.2)', () => {
  it('normalizes standard 09 mobile numbers to 11 digits', () => {
    assert.strictEqual(normalizeIranianMobile('09123456789'), '09123456789');
    assert.strictEqual(normalizeIranianMobile('09351234567'), '09351234567');
    assert.strictEqual(normalizeIranianMobile('09901234567'), '09901234567');
  });

  it('normalizes +98, 0098, 98, and 9 prefixes to 09', () => {
    assert.strictEqual(normalizeIranianMobile('+989123456789'), '09123456789');
    assert.strictEqual(normalizeIranianMobile('00989123456789'), '09123456789');
    assert.strictEqual(normalizeIranianMobile('989123456789'), '09123456789');
    assert.strictEqual(normalizeIranianMobile('9123456789'), '09123456789');
  });

  it('normalizes Persian and Arabic numerals', () => {
    assert.strictEqual(normalizeIranianMobile('۰۹۱۲۳۴۵۶۷۸۹'), '09123456789');
    assert.strictEqual(normalizeIranianMobile('+۹۸۹۱۲۳۴۵۶۷۸۹'), '09123456789');
    assert.strictEqual(normalizeIranianMobile('٠٩١٢٣٤٥٦٧٨٩'), '09123456789');
    assert.strictEqual(normalizeIranianMobile('+٩٨٩١٢٣٤٥٦٧٨٩'), '09123456789');
  });

  it('handles spaces, dashes, parentheses, and mixed formatting', () => {
    assert.strictEqual(normalizeIranianMobile('0912-345-6789'), '09123456789');
    assert.strictEqual(normalizeIranianMobile('+98 (912) 345 6789'), '09123456789');
    assert.strictEqual(normalizeIranianMobile('۰۹۱۲ ۳۴۵ ۶۷۸۹'), '09123456789');
    assert.strictEqual(normalizeIranianMobile('0912 345 67 89'), '09123456789');
  });

  it('rejects invalid numbers, landlines, and non-mobiles', () => {
    assert.strictEqual(normalizeIranianMobile('02188888888'), null); // Tehran landline
    assert.strictEqual(normalizeIranianMobile('021-12345678'), null);
    assert.strictEqual(normalizeIranianMobile('0912345678'), null); // 10 digits
    assert.strictEqual(normalizeIranianMobile('091234567890'), null); // 12 digits
    assert.strictEqual(normalizeIranianMobile('abcdefghijk'), null);
    assert.strictEqual(normalizeIranianMobile(''), null);
    assert.strictEqual(normalizeIranianMobile(null), null);
    assert.strictEqual(normalizeIranianMobile(undefined), null);

    assert.strictEqual(isValidIranianMobile('09123456789'), true);
    assert.strictEqual(isValidIranianMobile('+989123456789'), true);
    assert.strictEqual(isValidIranianMobile('۰۹۱۲۳۴۵۶۷۸۹'), true);
    assert.strictEqual(isValidIranianMobile('02188888888'), false);
    assert.strictEqual(isValidIranianMobile(''), false);
  });

  it('converts Persian and Arabic digits in arbitrary text with normalizePersianNumbers', () => {
    assert.strictEqual(normalizePersianNumbers('۱۲۳۴۵'), '12345');
    assert.strictEqual(normalizePersianNumbers('١٢٣٤٥'), '12345');
    assert.strictEqual(normalizePersianNumbers('کد: ۰۹۱۲-۳۴۵-۶۷۸۹'), 'کد: 0912-345-6789');
  });
});
