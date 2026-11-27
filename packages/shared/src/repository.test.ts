import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import path from 'node:path';
import fs from 'node:fs';
import {
  SqliteRepository,
  InMemoryRepository,
  IRepository,
  SiteProjectConfig,
  closeDb,
} from './index.js';

function runRepositoryTestSuite(name: string, getRepo: () => IRepository) {
  describe(`Repository Test Suite: ${name}`, () => {
    let repo: IRepository;

    before(() => {
      repo = getRepo();
    });

    it('creates and finds users by phone', () => {
      const user1 = repo.findOrCreateUserByPhone('09121111111');
      assert.ok(user1.id);
      assert.strictEqual(user1.phone, '09121111111');

      // Calling again returns the exact same user
      const user2 = repo.findOrCreateUserByPhone('09121111111');
      assert.strictEqual(user2.id, user1.id);

      const fetchedById = repo.getUserById(user1.id);
      assert.strictEqual(fetchedById?.phone, '09121111111');

      const fetchedByPhone = repo.getUserByPhone('09121111111');
      assert.strictEqual(fetchedByPhone?.id, user1.id);
    });

    it('handles OTP lifecycle: create, rate limit, attempts, consumption', () => {
      const phone = '09122222222';

      // 1. Create OTP
      const otp = repo.createOtp(phone, '123456', 2 * 60 * 1000);
      assert.ok(otp.id);
      assert.strictEqual(otp.phone, phone);
      assert.strictEqual(otp.attempts, 0);
      assert.strictEqual(otp.consumedAt, null);

      // 2. Rate limit check (active OTP created just now)
      assert.strictEqual(repo.isOtpRateLimited(phone, 60), true);

      // 3. Find active OTP
      const active = repo.getLatestActiveOtp(phone);
      assert.strictEqual(active?.id, otp.id);

      // 4. Increment attempts
      const attempts1 = repo.incrementOtpAttempts(otp.id);
      assert.strictEqual(attempts1, 1);
      const attempts2 = repo.incrementOtpAttempts(otp.id);
      assert.strictEqual(attempts2, 2);

      // 5. Mark consumed
      repo.markOtpConsumed(otp.id);
      const afterConsumed = repo.getLatestActiveOtp(phone);
      assert.strictEqual(afterConsumed, null);
    });

    it('creates, validates, and deletes sessions', () => {
      const user = repo.findOrCreateUserByPhone('09123333333');
      const { session, rawToken } = repo.createSession(user.id);

      assert.ok(rawToken);
      assert.strictEqual(session.userId, user.id);

      // Validate session with raw token
      const validated = repo.validateSession(rawToken);
      assert.ok(validated);
      assert.strictEqual(validated.user.id, user.id);
      assert.strictEqual(validated.user.phone, '09123333333');

      // Validate invalid token fails
      assert.strictEqual(repo.validateSession('invalid-random-token'), null);

      // Delete session
      const deleted = repo.deleteSession(rawToken);
      assert.strictEqual(deleted, true);

      // After deletion, validation fails
      assert.strictEqual(repo.validateSession(rawToken), null);
    });

    it('saves, retrieves, lists, links, and deletes projects', () => {
      const userA = repo.findOrCreateUserByPhone('09124444444');
      const userB = repo.findOrCreateUserByPhone('09125555555');

      const mockConfig: SiteProjectConfig = {
        projectId: 'proj_test_cafe',
        tier: 'fast',
        business: {
          handle: 'testcafe',
          vertical: 'cafe-restaurant',
          name: 'کافه تست',
          tagline: 'بهترین قهوه',
          brandTone: 'صمیمی',
          logo: '/storage/sites/testcafe/assets/logo.webp',
          heroImage: '/storage/sites/testcafe/assets/hero.webp',
          phones: ['09124444444'],
          whatsapp: null,
          socials: { instagram: 'testcafe' },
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
            '--color-secondary': '#A0AEC0',
            '--color-bg': '#F7FAFC',
            '--color-surface': '#FFFFFF',
            '--color-text': '#1A202C',
          },
        },
        sectionsOrder: [{ key: 'hero', enabled: true }],
        studioMeta: { aiEditsUsed: 0, aiEditsLimit: 3, showAppwebinoBadge: true },
        publish: {
          mode: 'subdomain',
          subdomain: 'testcafe',
          customDomain: null,
          ownerPhone: '09124444444',
          consentAcceptedAt: null,
          status: 'live',
        },
      };

      // 1. Save unowned project
      repo.saveProject(mockConfig);

      // 2. Get project by handle / subdomain / id
      assert.strictEqual(repo.getProject('proj_test_cafe')?.business.name, 'کافه تست');
      assert.strictEqual(repo.getProject('testcafe')?.business.name, 'کافه تست');

      // 3. Link project to userA
      const linked = repo.linkProjectToOwner('testcafe', userA.id);
      assert.ok(linked);
      assert.strictEqual(linked.ownerUserId, userA.id);

      // 4. List userA's projects
      const userASites = repo.listProjects({ ownerUserId: userA.id });
      assert.strictEqual(userASites.length, 1);
      assert.strictEqual(userASites[0].projectId, 'proj_test_cafe');

      // 5. UserB should have 0 projects
      const userBSites = repo.listProjects({ ownerUserId: userB.id });
      assert.strictEqual(userBSites.length, 0);

      // 6. Delete project
      const deleted = repo.deleteProject('proj_test_cafe', userA.id);
      assert.strictEqual(deleted, true);

      assert.strictEqual(repo.getProject('proj_test_cafe'), null);
      assert.strictEqual(repo.listProjects({ ownerUserId: userA.id }).length, 0);
    });
  });
}

// 1. Test InMemoryRepository
runRepositoryTestSuite('InMemoryRepository (Test Double)', () => new InMemoryRepository());

// 2. Test SqliteRepository (Real SQLite driver)
const testDbPath = path.join(process.cwd(), 'storage', 'test-repo.db');
describe('SqliteRepository Driver & Disk Crawl Integration', () => {
  before(() => {
    if (fs.existsSync(testDbPath)) {
      try { fs.unlinkSync(testDbPath); } catch {}
    }
  });

  after(() => {
    closeDb();
    if (fs.existsSync(testDbPath)) {
      try { fs.unlinkSync(testDbPath); } catch {}
    }
  });

  runRepositoryTestSuite('SqliteRepository (Real better-sqlite3)', () => new SqliteRepository(testDbPath));

  it('links real @appwebino crawl on disk to a user and lists it', () => {
    const sqliteRepo = new SqliteRepository(testDbPath);
    const user = sqliteRepo.findOrCreateUserByPhone('09129999999');

    // Claim / link @appwebino (which was crawled and saved on disk in earlier phases)
    const claimed = sqliteRepo.linkProjectToOwner('appwebino', user.id);
    assert.ok(claimed, 'Expected @appwebino to be found on disk and linked');
    assert.strictEqual(claimed.business.handle, 'appwebino');
    assert.strictEqual(claimed.ownerUserId, user.id);

    // List user's sites
    const userSites = sqliteRepo.listProjects({ ownerUserId: user.id });
    assert.ok(userSites.length >= 1);
    const appwebinoSite = userSites.find((s) => s.business.handle === 'appwebino');
    assert.ok(appwebinoSite);
    assert.strictEqual(appwebinoSite?.business.name, claimed.business.name);
  });
});
