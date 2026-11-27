import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {
  validateDomain,
  computeDnsRequirements,
  checkDomainDns,
  connectCustomDomain,
  verifyAndUpdateCustomDomain,
  type DnsResolver,
} from './index.js';
import { VersionStore } from '@instasite/crawler';

describe('Custom Domain — Validation', () => {
  it('validates and normalizes valid domains', () => {
    const res1 = validateDomain('appwebino.ir');
    assert.equal(res1.valid, true);
    assert.equal(res1.normalized, 'appwebino.ir');
    assert.equal(res1.isApex, true);
    assert.equal(res1.hostLabel, '@');

    const res2 = validateDomain('https://sub.mybrand.com/test?query=1');
    assert.equal(res2.valid, true);
    assert.equal(res2.normalized, 'sub.mybrand.com');
    assert.equal(res2.isApex, false);
    assert.equal(res2.hostLabel, 'sub');

    const res3 = validateDomain('portal.company.co.ir');
    assert.equal(res3.valid, true);
    assert.equal(res3.normalized, 'portal.company.co.ir');
    assert.equal(res3.isApex, false);
    assert.equal(res3.hostLabel, 'portal');

    const res4 = validateDomain('company.co.ir');
    assert.equal(res4.valid, true);
    assert.equal(res4.normalized, 'company.co.ir');
    assert.equal(res4.isApex, true);
    assert.equal(res4.hostLabel, '@');
  });

  it('rejects invalid domain formats', () => {
    assert.equal(validateDomain('').valid, false);
    assert.equal(validateDomain('    ').valid, false);
    assert.equal(validateDomain('nodot').valid, false);
    assert.equal(validateDomain('bad..domain.com').valid, false);
    assert.equal(validateDomain('-badlabel.com').valid, false);
    assert.equal(validateDomain('badlabel-.com').valid, false);
    assert.equal(validateDomain('domain.123').valid, false);
    assert.equal(validateDomain('space in domain.com').valid, false);
    assert.equal(validateDomain('http://').valid, false);
  });
});

describe('Custom Domain — Server Target & DNS Requirements Computation', () => {
  it('plainly reports unconfigured server targets without inventing fake IPs or hosts', () => {
    const res = computeDnsRequirements('mybrand.ir', {
      CUSTOM_DOMAIN_CNAME_TARGET: '',
      CUSTOM_DOMAIN_A_IP: '',
    });
    assert.equal(res.configured, false);
    assert.equal(res.message, 'server target not configured yet — Phase 6');
    assert.deepEqual(res.records, []);
  });

  it('computes exact CNAME record for subdomains', () => {
    const res = computeDnsRequirements('store.mybrand.ir', {
      CUSTOM_DOMAIN_CNAME_TARGET: 'cname.pwacreat.ir',
      CUSTOM_DOMAIN_A_IP: '',
    });
    assert.equal(res.configured, true);
    assert.equal(res.records.length, 1);
    assert.deepEqual(res.records[0], {
      type: 'CNAME',
      host: 'store',
      target: 'cname.pwacreat.ir',
      ttl: 3600,
    });
  });

  it('computes exact A record for apex domains when A_IP is configured', () => {
    const res = computeDnsRequirements('mybrand.ir', {
      CUSTOM_DOMAIN_CNAME_TARGET: '',
      CUSTOM_DOMAIN_A_IP: '185.190.10.25',
    });
    assert.equal(res.configured, true);
    assert.equal(res.records.length, 1);
    assert.deepEqual(res.records[0], {
      type: 'A',
      host: '@',
      target: '185.190.10.25',
      ttl: 3600,
    });
  });

  it('computes both A and www CNAME records when both env values are configured', () => {
    const res = computeDnsRequirements('mybrand.ir', {
      CUSTOM_DOMAIN_CNAME_TARGET: 'cname.pwacreat.ir',
      CUSTOM_DOMAIN_A_IP: '185.190.10.25',
    });
    assert.equal(res.configured, true);
    assert.equal(res.records.length, 2);
    assert.deepEqual(res.records[0], {
      type: 'A',
      host: '@',
      target: '185.190.10.25',
      ttl: 3600,
    });
    assert.deepEqual(res.records[1], {
      type: 'CNAME',
      host: 'www',
      target: 'cname.pwacreat.ir',
      ttl: 3600,
    });
  });
});

describe('Custom Domain — Status Checker (Mocked DNS Resolver)', () => {
  it('returns connected when CNAME correctly matches target', async () => {
    const mockResolver: DnsResolver = {
      async resolveCname(domain: string) {
        if (domain === 'store.mybrand.ir') return ['cname.pwacreat.ir.'];
        return [];
      },
      async resolve4() {
        return [];
      },
    };

    const res = await checkDomainDns('store.mybrand.ir', {
      env: { CUSTOM_DOMAIN_CNAME_TARGET: 'cname.pwacreat.ir' },
      resolver: mockResolver,
    });

    assert.equal(res.status, 'connected');
    assert.equal(res.matched, true);
    assert.equal(res.matchType, 'CNAME');
    assert.equal(res.matchedTarget, 'cname.pwacreat.ir');
    assert.deepEqual(res.actualDns.cnameRecords, ['cname.pwacreat.ir.']);
  });

  it('returns connected when A record correctly matches target', async () => {
    const mockResolver: DnsResolver = {
      async resolveCname() {
        return [];
      },
      async resolve4(domain: string) {
        if (domain === 'mybrand.ir') return ['185.190.10.25'];
        return [];
      },
    };

    const res = await checkDomainDns('mybrand.ir', {
      env: { CUSTOM_DOMAIN_A_IP: '185.190.10.25' },
      resolver: mockResolver,
    });

    assert.equal(res.status, 'connected');
    assert.equal(res.matched, true);
    assert.equal(res.matchType, 'A');
    assert.equal(res.matchedTarget, '185.190.10.25');
  });

  it('returns pending_dns when DNS points to a wrong target', async () => {
    const mockResolver: DnsResolver = {
      async resolveCname() {
        return ['other-host.example.com'];
      },
      async resolve4() {
        return ['93.184.216.34'];
      },
    };

    const res = await checkDomainDns('store.mybrand.ir', {
      env: { CUSTOM_DOMAIN_CNAME_TARGET: 'cname.pwacreat.ir', CUSTOM_DOMAIN_A_IP: '185.190.10.25' },
      resolver: mockResolver,
    });

    assert.equal(res.status, 'pending_dns');
    assert.equal(res.matched, false);
    assert.deepEqual(res.actualDns.cnameRecords, ['other-host.example.com']);
    assert.deepEqual(res.actualDns.aRecords, ['93.184.216.34']);
    assert.ok(res.message.includes('DNS is pointing elsewhere'));
  });

  it('returns pending_dns when domain has no DNS records at all', async () => {
    const mockResolver: DnsResolver = {
      async resolveCname() {
        return [];
      },
      async resolve4() {
        return [];
      },
    };

    const res = await checkDomainDns('unregistered-brand-12345.ir', {
      env: { CUSTOM_DOMAIN_CNAME_TARGET: 'cname.pwacreat.ir' },
      resolver: mockResolver,
    });

    assert.equal(res.status, 'pending_dns');
    assert.equal(res.matched, false);
    assert.deepEqual(res.actualDns.cnameRecords, []);
    assert.deepEqual(res.actualDns.aRecords, []);
    assert.ok(res.message.includes('No DNS records'));
  });

  it('returns pending_dns when server targets are not configured in env', async () => {
    const mockResolver: DnsResolver = {
      async resolveCname() {
        return ['cname.pwacreat.ir'];
      },
      async resolve4() {
        return ['185.190.10.25'];
      },
    };

    const res = await checkDomainDns('mybrand.ir', {
      env: { CUSTOM_DOMAIN_CNAME_TARGET: '', CUSTOM_DOMAIN_A_IP: '' },
      resolver: mockResolver,
    });

    assert.equal(res.status, 'pending_dns');
    assert.equal(res.matched, false);
    assert.equal(res.message, 'server target not configured yet — Phase 6');
  });
});

describe('Custom Domain — Connect Flow & VersionStore Integration', () => {
  let tempBaseDir: string;
  const testHandle = 'testcustomdomain';

  beforeEach(async () => {
    tempBaseDir = await fs.mkdtemp(path.join(os.tmpdir(), 'instasite-domain-test-'));
    const siteDir = path.join(tempBaseDir, testHandle);
    await fs.mkdir(siteDir, { recursive: true });

    // Initial site config (v1)
    const initialConfig = {
      projectId: 'project-domain-1',
      tier: 'fast',
      business: {
        handle: testHandle,
        vertical: 'retail-shop',
        name: 'فروشگاه نمونه تستی',
        tagline: 'تست تگ‌لاین',
        brandTone: 'friendly',
        logo: `/storage/sites/${testHandle}/assets/logo.webp`,
        heroImage: `/storage/sites/${testHandle}/assets/hero.webp`,
        phones: ['09120000000'],
        whatsapp: null,
        socials: { instagram: `https://instagram.com/${testHandle}` },
        addresses: [],
        services: [],
        gallery: [],
        faqs: [],
      },
      design: {
        template: 'modern',
        paletteId: 'navy-silver',
        tokens: {
          '--color-primary': '#0F2744',
          '--color-secondary': '#C0C7D0',
          '--color-bg': '#FFFFFF',
          '--color-surface': '#F4F6F8',
          '--color-text': '#111827',
        },
      },
      sectionsOrder: [{ key: 'hero', enabled: true }],
      studioMeta: { aiEditsUsed: 0, aiEditsLimit: 3, showAppwebinoBadge: true },
      publish: {
        mode: 'subdomain',
        subdomain: testHandle,
        customDomain: null,
        ownerPhone: null,
        consentAcceptedAt: null,
        status: 'draft',
      },
    };

    const initialPayload = {
      config: initialConfig,
      sourceHandle: testHandle,
      fetchedAt: new Date().toISOString(),
      isDemo: false,
      summary: {
        name: initialConfig.business.name,
        serviceCount: 0,
        galleryCount: 0,
        phonesFound: 1,
        hasWhatsapp: false,
        externalUrl: null,
        highlightCount: 0,
        postCount: 0,
      },
      currentVersion: 1,
      versionMeta: {
        version: 1,
        timestamp: new Date().toISOString(),
        changeSummary: 'Initial crawl setup',
        action: 'initial_crawl',
      },
    };

    // Save v1 via VersionStore
    const store = new VersionStore(tempBaseDir);
    await store.saveVersion({
      handle: testHandle,
      siteConfig: initialPayload as any,
      changeSummary: 'Initial crawl setup',
      action: 'initial_crawl',
    });
  });

  afterEach(async () => {
    try {
      await fs.rm(tempBaseDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  });

  it('persists a new version in VersionStore when custom domain is connected', async () => {
    const store = new VersionStore(tempBaseDir);
    const versionsBefore = await store.listVersions(testHandle);
    assert.equal(versionsBefore.length, 1);

    const result = await connectCustomDomain({
      handle: testHandle,
      domain: 'shop.myteststore.ir',
      storageDir: tempBaseDir,
      env: { CUSTOM_DOMAIN_CNAME_TARGET: 'cname.pwacreat.ir' },
    });

    assert.equal(result.success, true);
    assert.equal(result.domain, 'shop.myteststore.ir');
    assert.equal(result.status, 'pending_dns');
    assert.equal(result.version, 2);
    assert.equal(result.config.customDomain?.domain, 'shop.myteststore.ir');
    assert.equal(result.config.customDomain?.status, 'pending_dns');
    assert.ok(result.config.customDomain?.requestedAt);
    assert.equal(result.config.customDomain?.lastCheckedAt, null);
    assert.equal(result.config.publish.customDomain, 'shop.myteststore.ir');
    assert.equal(result.config.publish.mode, 'custom-domain');

    // Confirm VersionStore created v2.json and left v1.json untouched
    const versionsAfter = await store.listVersions(testHandle);
    assert.equal(versionsAfter.length, 2);
    assert.equal(versionsAfter[0].version, 1);
    assert.equal(versionsAfter[1].version, 2);
    assert.ok(versionsAfter[1].changeSummary.includes('shop.myteststore.ir'));

    const v1Record = await store.getVersion(testHandle, 1);
    assert.equal(v1Record?.siteConfig.config.customDomain?.domain, undefined);

    const v2Record = await store.getVersion(testHandle, 2);
    assert.equal(v2Record?.siteConfig.config.customDomain?.domain, 'shop.myteststore.ir');
    assert.equal(v2Record?.siteConfig.config.customDomain?.status, 'pending_dns');
  });

  it('transitions to connected and creates a new immutable version when DNS verification succeeds', async () => {
    // 1. Connect custom domain (version 2)
    await connectCustomDomain({
      handle: testHandle,
      domain: 'shop.myteststore.ir',
      storageDir: tempBaseDir,
      env: { CUSTOM_DOMAIN_CNAME_TARGET: 'cname.pwacreat.ir' },
    });

    // 2. Verify with failing DNS resolver -> stays pending_dns, no new version created
    const pendingResolver: DnsResolver = {
      async resolveCname() { return ['wrong-target.com']; },
      async resolve4() { return []; },
    };

    const pendingResult = await verifyAndUpdateCustomDomain({
      handle: testHandle,
      storageDir: tempBaseDir,
      env: { CUSTOM_DOMAIN_CNAME_TARGET: 'cname.pwacreat.ir' },
      resolver: pendingResolver,
    });

    assert.equal(pendingResult.currentStatus, 'pending_dns');
    assert.equal(pendingResult.versionUpdated, false);
    assert.equal(pendingResult.version, 2);

    // 3. Verify with matching DNS resolver -> transitions to connected, creates version 3!
    const connectedResolver: DnsResolver = {
      async resolveCname(domain: string) {
        if (domain === 'shop.myteststore.ir') return ['cname.pwacreat.ir'];
        return [];
      },
      async resolve4() { return []; },
    };

    const connectedResult = await verifyAndUpdateCustomDomain({
      handle: testHandle,
      storageDir: tempBaseDir,
      env: { CUSTOM_DOMAIN_CNAME_TARGET: 'cname.pwacreat.ir' },
      resolver: connectedResolver,
    });

    assert.equal(connectedResult.currentStatus, 'connected');
    assert.equal(connectedResult.versionUpdated, true);
    assert.equal(connectedResult.version, 3);

    const store = new VersionStore(tempBaseDir);
    const versions = await store.listVersions(testHandle);
    assert.equal(versions.length, 3);

    const v3Record = await store.getVersion(testHandle, 3);
    assert.equal(v3Record?.siteConfig.config.customDomain?.status, 'connected');
    assert.ok(v3Record?.siteConfig.config.customDomain?.lastCheckedAt);
  });
});

describe('Custom Domain — Real DNS Lookup (Live Network)', () => {
  it('performs real lookup against live domain appwebino.ir and returns unconfigured message when env is absent', async () => {
    const result = await checkDomainDns('appwebino.ir', {
      env: { CUSTOM_DOMAIN_A_IP: '', CUSTOM_DOMAIN_CNAME_TARGET: '' },
    });

    assert.equal(result.domain, 'appwebino.ir');
    assert.equal(result.matched, false);
    assert.equal(result.status, 'pending_dns');
    assert.equal(result.message, 'server target not configured yet — Phase 6');
    assert.ok(result.actualDns.aRecords.length > 0, 'Real DNS resolves A record regardless of server target state');
  });

  it('performs real lookup against live domain appwebino.ir and returns honest mismatch verdict when target does not match', async () => {
    const result = await checkDomainDns('appwebino.ir', {
      env: {
        CUSTOM_DOMAIN_A_IP: '185.190.10.25',
        CUSTOM_DOMAIN_CNAME_TARGET: 'cname.pwacreat.ir',
      },
    });

    assert.equal(result.domain, 'appwebino.ir');
    assert.equal(result.matched, false);
    assert.equal(result.status, 'pending_dns');
    // Real DNS returns its live IP (e.g. 198.18.0.153 or actual hosting IP)
    assert.ok(result.actualDns.aRecords.length > 0, 'Real DNS should resolve at least one A record for appwebino.ir');
    assert.ok(
      result.message.includes('DNS is pointing elsewhere') ||
      result.message.includes('No DNS records'),
      `Expected honest mismatch verdict, got: ${result.message}`
    );
  });
});
