import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizePersianNumbers,
  extractMobileNumbers,
  extractLandlineNumbers,
  extractWhatsAppLink,
  extractAddresses,
  parseInstagramBio,
} from './persian-parser.js';

describe('Persian Parser Unit Tests (@doctor.jabbari sample)', () => {
  const sampleBio = `
دکتر علیرضا جباری
متخصص پوست، مو، زیبایی و لیزر 🩺
عضو انجمن متخصصین پوست ایران
رزرو نوبت و مشاوره واتساپ: ۰۹۱۲۳۴۵۶۷۸۹
تلفن مطب: ۰۲۱-۲۲۰۰۳۳۴۴ | ۰۲۱-۲۲۰۱۵۵۶۶
آدرس شعبه جردن: تهران، بلوار نلسون ماندلا (جردن)، خیابان تندیس، پلاک ۱۲، طبقه ۳
شعبه سعادت‌آباد: تهران، میدان کاج، خیابان سرو شرقی، پلاک ۲۵، واحد ۴
www.doctorjabbari.ir
`;

  it('should correctly normalize Persian & Arabic numbers to English digits', () => {
    assert.equal(normalizePersianNumbers('۰۱۲۳۴۵۶۷۸۹'), '0123456789');
    assert.equal(normalizePersianNumbers('٠١٢٣٤٥٦٧٨٩'), '0123456789');
    assert.equal(normalizePersianNumbers('تلفن: ۰۹۱۲-۱۱۱-۲۲-۳۳'), 'تلفن: 0912-111-22-33');
  });

  it('should extract valid Iranian mobile numbers', () => {
    const mobiles = extractMobileNumbers(sampleBio);
    assert.deepEqual(mobiles, ['09123456789']);
  });

  it('should extract valid landline numbers with city codes', () => {
    const landlines = extractLandlineNumbers(sampleBio);
    assert.ok(landlines.includes('02122003344'));
    assert.ok(landlines.includes('02122015566'));
  });

  it('should extract WhatsApp link', () => {
    const waLink = extractWhatsAppLink(sampleBio);
    assert.equal(waLink, 'https://wa.me/989123456789');
  });

  it('should extract and normalize multi-branch addresses', () => {
    const addresses = extractAddresses(sampleBio);
    assert.equal(addresses.length, 2);
    assert.ok(addresses[0].text.includes('جردن'));
    assert.ok(addresses[0].text.includes('پلاک 12'));
    assert.ok(addresses[1].text.includes('سعادت‌آباد') || addresses[1].text.includes('سرو شرقی'));
  });

  it('should perform complete parse on bio and return structured result', () => {
    const result = parseInstagramBio(sampleBio);
    assert.equal(result.mobiles.length, 1);
    assert.equal(result.mobiles[0], '09123456789');
    assert.equal(result.landlines.length, 2);
    assert.equal(result.whatsapp, 'https://wa.me/989123456789');
    assert.equal(result.addresses.length, 2);
    assert.ok(result.cleanedBio.includes('دکتر علیرضا جباری'));
  });
});
