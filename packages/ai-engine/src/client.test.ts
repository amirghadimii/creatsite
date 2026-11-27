import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { InstasiteAiClient } from './client.js';
import { SiteProjectConfigSchema } from '@instasite/shared';

describe('AI Engine & Gemini 3.8 Flash Client Tests', () => {
  it('should generate valid fast site config conforming to SiteProjectConfigSchema', async () => {
    const client = new InstasiteAiClient({ isMockMode: true });

    const result = await client.generateFastSite({
      projectId: 'proj_test_001',
      handle: 'dr.rezaei',
      vertical: 'dental',
      bioText: 'مطب دندانپزشکی دکتر رضایی، ایمپلنت و زیبایی',
      detectedPhones: ['09121112233'],
      detectedAddresses: [{ branch: 'شعبه مرکزی', text: 'تهران، خیابان ولیعصر' }],
    });

    // Zod validation must pass
    const validated = SiteProjectConfigSchema.safeParse(result);
    assert.ok(validated.success, `Zod validation failed: ${JSON.stringify(validated.error?.errors)}`);

    // Brand rules check
    const serialized = JSON.stringify(result);
    assert.ok(!serialized.includes('تضمینی'), 'Word تضمینی must NOT appear in AI output');
    assert.equal(result.business.vertical, 'dental');
    assert.equal(result.publish.subdomain, 'drrezaei');
  });

  it('should generate valid custom site with customLayoutSpec', async () => {
    const client = new InstasiteAiClient({ isMockMode: true });

    const result = await client.generateCustomSite({
      projectId: 'proj_test_002',
      handle: 'royal.beauty',
      vertical: 'beauty-clinic',
      bioText: 'کلینیک پوست و مو رویال',
      brandIdentityNotes: 'سبک اختصاصی با دیزاین بنتو گرید',
    });

    assert.equal(result.tier, 'custom');
    assert.equal(result.design.template, 'custom');
    assert.ok(result.design.customLayoutSpec);
    assert.equal(result.design.customLayoutSpec?.heroVariant, 'split-arch');
  });

  it('should support editStyle without exceeding limits and without brand violations', async () => {
    const client = new InstasiteAiClient({ isMockMode: true });

    const initial = await client.generateFastSite({
      projectId: 'proj_test_003',
      handle: 'cafe.vanak',
      vertical: 'cafe-restaurant',
      bioText: 'کافه دنج ونک با قهوه‌های تخصصی',
    });

    const updated = await client.editStyle(initial, 'رنگ سایت را به سبز زمردی تغییر بده');

    assert.equal(updated.studioMeta.aiEditsUsed, 1);
    assert.notEqual(updated.design.paletteId, initial.design.paletteId);
    assert.ok(!JSON.stringify(updated).includes('تضمینی'));
  });

  it('should support editStructure and increment aiEditsUsed counter', async () => {
    const client = new InstasiteAiClient({ isMockMode: true });

    const initial = await client.generateFastSite({
      projectId: 'proj_test_004',
      handle: 'tech.repair',
      vertical: 'technical-service',
      bioText: 'تعمیرات تخصصی لوازم برقی',
    });

    const updated = await client.editStructure(initial, 'یک خدمت جدید برای تعمیر فوری اضافه کن');

    assert.equal(updated.studioMeta.aiEditsUsed, 1);
    assert.ok(updated.business.services.length > initial.business.services.length);
  });
});
