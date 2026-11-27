import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { normalizeIranianMobile, isValidIranianMobile } from './phone.js';
import {
  generateOtpCode,
  hashOtpCode,
  generateSessionToken,
  hashSessionToken,
} from './auth/crypto.js';
import {
  DevOutboxSmsSender,
  ProductionSmsSender,
  getSmsSender,
} from './auth/sms.js';
import path from 'node:path';
import fs from 'node:fs';

describe('Iranian Mobile Normalization & Validation', () => {
  it('normalizes standard 09 mobile numbers', () => {
    assert.strictEqual(normalizeIranianMobile('09123456789'), '09123456789');
    assert.strictEqual(normalizeIranianMobile('09351234567'), '09351234567');
    assert.strictEqual(normalizeIranianMobile('09901234567'), '09901234567');
  });

  it('normalizes +98, 0098, and 98 prefixes', () => {
    assert.strictEqual(normalizeIranianMobile('+989123456789'), '09123456789');
    assert.strictEqual(normalizeIranianMobile('00989123456789'), '09123456789');
    assert.strictEqual(normalizeIranianMobile('989123456789'), '09123456789');
    assert.strictEqual(normalizeIranianMobile('9123456789'), '09123456789');
  });

  it('normalizes Persian and Arabic numerals', () => {
    assert.strictEqual(normalizeIranianMobile('۰۹۱۲۳۴۵۶۷۸۹'), '09123456789');
    assert.strictEqual(normalizeIranianMobile('+۹۸۹۱۲۳۴۵۶۷۸۹'), '09123456789');
    assert.strictEqual(normalizeIranianMobile('٠٩١٢٣٤٥٦٧٨٩'), '09123456789');
  });

  it('handles spaces, dashes, and parentheses', () => {
    assert.strictEqual(normalizeIranianMobile('0912-345-6789'), '09123456789');
    assert.strictEqual(normalizeIranianMobile('+98 (912) 345 6789'), '09123456789');
    assert.strictEqual(normalizeIranianMobile('۰۹۱۲ ۳۴۵ ۶۷۸۹'), '09123456789');
  });

  it('rejects invalid numbers, landlines, and non-mobiles', () => {
    assert.strictEqual(normalizeIranianMobile('02188888888'), null); // Tehran landline
    assert.strictEqual(normalizeIranianMobile('0912345678'), null); // too short (10 digits)
    assert.strictEqual(normalizeIranianMobile('091234567890'), null); // too long (12 digits)
    assert.strictEqual(normalizeIranianMobile('abcdefghijk'), null);
    assert.strictEqual(normalizeIranianMobile(''), null);
    assert.strictEqual(normalizeIranianMobile(null), null);
    assert.strictEqual(normalizeIranianMobile(undefined), null);

    assert.strictEqual(isValidIranianMobile('09123456789'), true);
    assert.strictEqual(isValidIranianMobile('02188888888'), false);
  });
});

describe('Auth Crypto (OTP & Sessions)', () => {
  it('generates 6-digit OTP codes within 100000..999999', () => {
    for (let i = 0; i < 20; i++) {
      const code = generateOtpCode();
      assert.strictEqual(code.length, 6);
      assert.match(code, /^\d{6}$/);
      const num = parseInt(code, 10);
      assert.ok(num >= 100000 && num <= 999999);
    }
  });

  it('hashes OTP codes consistently with phone salting', () => {
    const hash1 = hashOtpCode('123456', '09123456789');
    const hash2 = hashOtpCode('123456', '09123456789');
    const hashOtherPhone = hashOtpCode('123456', '09351234567');

    assert.strictEqual(hash1, hash2);
    assert.notStrictEqual(hash1, hashOtherPhone);
    assert.strictEqual(hash1.length, 64); // SHA-256 hex length
  });

  it('generates secure 64-char hex session tokens and hashes them', () => {
    const token = generateSessionToken();
    assert.strictEqual(token.length, 64);
    assert.match(token, /^[0-9a-f]{64}$/);

    const tokenHash = hashSessionToken(token);
    assert.strictEqual(tokenHash.length, 64);
    assert.notStrictEqual(token, tokenHash);
  });
});

describe('Pluggable SMS Sender (Dev Outbox & Production)', () => {
  const testOutboxPath = path.join(process.cwd(), 'storage', 'test-sms-outbox.json');

  beforeEach(() => {
    if (fs.existsSync(testOutboxPath)) {
      fs.unlinkSync(testOutboxPath);
    }
  });

  it('DevOutboxSmsSender writes code to local outbox file in dev/test', async () => {
    const sender = new DevOutboxSmsSender(testOutboxPath);
    const result = await sender.sendOtp('09123456789', '849201');

    assert.strictEqual(result.success, true);
    assert.ok(result.messageId);

    const latest = sender.getLatestCode('09123456789');
    assert.strictEqual(latest, '849201');

    // Verify file on disk
    assert.ok(fs.existsSync(testOutboxPath));
    const entries = JSON.parse(fs.readFileSync(testOutboxPath, 'utf-8'));
    assert.strictEqual(entries.length, 1);
    assert.strictEqual(entries[0].phone, '09123456789');
    assert.strictEqual(entries[0].code, '849201');
  });

  it('ProductionSmsSender fails loudly when SMS provider is not configured', async () => {
    const prevProvider = process.env.SMS_PROVIDER;
    delete process.env.SMS_PROVIDER;

    try {
      const sender = new ProductionSmsSender();
      await assert.rejects(
        async () => {
          await sender.sendOtp('09123456789', '123456');
        },
        /SMS provider not configured/
      );
    } finally {
      if (prevProvider) process.env.SMS_PROVIDER = prevProvider;
    }
  });

  it('ProductionSmsSender fails loudly if Kavenegar is configured without API key', async () => {
    const prevProvider = process.env.SMS_PROVIDER;
    const prevKey = process.env.KAVENEGAR_API_KEY;
    process.env.SMS_PROVIDER = 'kavenegar';
    delete process.env.KAVENEGAR_API_KEY;

    try {
      const sender = new ProductionSmsSender();
      await assert.rejects(
        async () => {
          await sender.sendOtp('09123456789', '123456');
        },
        /KAVENEGAR_API_KEY is not set/
      );
    } finally {
      if (prevProvider) process.env.SMS_PROVIDER = prevProvider;
      else delete process.env.SMS_PROVIDER;
      if (prevKey) process.env.KAVENEGAR_API_KEY = prevKey;
    }
  });
});
