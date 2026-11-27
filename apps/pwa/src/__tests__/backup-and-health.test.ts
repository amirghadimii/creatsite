import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import Database from 'better-sqlite3';
import {
  SqliteRepository,
  closeDb,
  logger,
  setLogDirectory,
} from '@instasite/shared';
import { PersistentProjectStore, store } from '../lib/store';
import { _resetAdminLoggedState } from '../lib/admin-auth';

// Handlers & Scripts under test
import { runBackup } from '../../../../scripts/backup.mjs';
import { runRestore, validateBackup } from '../../../../scripts/restore.mjs';
import { GET as handleAdminHealthGet } from '../app/api/admin/health/route';

const testDir = path.join(process.cwd(), 'storage', 'test-task-7-2');
const testDbPath = path.join(testDir, 'instasite.db');
const testStorageDir = testDir;
const testSitesDir = path.join(testDir, 'sites');
const testBackupsDir = path.join(testDir, 'backups');
const testLogsDir = path.join(testDir, 'logs');

describe('Task 7.2: Backup, Restore & Error Monitoring', () => {
  const adminPhone = '09128888888';
  const regularPhone = '09121234567';

  let adminToken: string;
  let regularToken: string;

  before(() => {
    // Setup isolated environment
    process.env.SQLITE_DB_PATH = testDbPath;
    process.env.STORAGE_BASE_DIR = testSitesDir;
    process.env.BACKUPS_DIR = testBackupsDir;
    process.env.ADMIN_PHONES = adminPhone;
    (process.env as any).NODE_ENV = 'test';

    _resetAdminLoggedState();
    closeDb();

    if (fs.existsSync(testDir)) {
      try { fs.rmSync(testDir, { recursive: true, force: true }); } catch {}
    }
    fs.mkdirSync(testDir, { recursive: true });
    fs.mkdirSync(testSitesDir, { recursive: true });
    fs.mkdirSync(testBackupsDir, { recursive: true });
    fs.mkdirSync(testLogsDir, { recursive: true });

    setLogDirectory(testLogsDir);

    const testRepo = new SqliteRepository(testDbPath);
    (globalThis as any).__instasite_sqlite_store__ = new PersistentProjectStore(testRepo);

    // 1. Regular User
    const regUser = store.findOrCreateUserByPhone(regularPhone);
    const regSession = store.createSession(regUser.id);
    regularToken = regSession.rawToken;

    // 2. Admin User
    const admUser = store.findOrCreateUserByPhone(adminPhone);
    const admSession = store.createSession(admUser.id);
    adminToken = admSession.rawToken;

    // 3. Seed test site in storage/sites/
    const sampleSiteDir = path.join(testSitesDir, 'sample-shop');
    fs.mkdirSync(sampleSiteDir, { recursive: true });
    fs.writeFileSync(
      path.join(sampleSiteDir, 'site-config.json'),
      JSON.stringify({ handle: 'sample-shop', name: 'فروشگاه نمونه' }),
      'utf8'
    );
  });

  after(() => {
    closeDb();
    setLogDirectory(null);
    try {
      fs.rmSync(testDir, { recursive: true, force: true });
    } catch {}
  });

  describe('1. Backup Script (scripts/backup.mjs)', () => {
    it('produces a timestamped backup folder with consistent SQLite DB and manifest.json', async () => {
      const backupResult = await runBackup({
        rootDir: testDir,
        storageDir: testStorageDir,
        backupsDir: testBackupsDir,
        dbPath: testDbPath,
        sitesDir: testSitesDir,
        slug: '20261125-100001',
      });

      assert.equal(backupResult.success, true);
      assert.ok(fs.existsSync(backupResult.backupDir), 'Backup directory should exist');

      // Verify manifest
      const manifestPath = path.join(backupResult.backupDir, 'manifest.json');
      assert.ok(fs.existsSync(manifestPath), 'manifest.json should exist');

      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      assert.ok(manifest.timestamp, 'manifest has timestamp');
      assert.ok(manifest.appVersion, 'manifest has appVersion');
      assert.ok(manifest.db.sizeBytes > 0, 'manifest records non-zero DB size');
      assert.ok(manifest.fileCounts.total >= 3, 'manifest records file counts');
      assert.equal(manifest.fileCounts.db, 1);
      assert.equal(manifest.fileCounts.manifest, 1);
      assert.ok(manifest.fileCounts.sites >= 1);

      // Verify DB copy can be opened and queried directly
      const backupDbFile = path.join(backupResult.backupDir, 'instasite.db');
      assert.ok(fs.existsSync(backupDbFile), 'Backup DB file should exist');

      const backupDb = new Database(backupDbFile, { readonly: true });
      const userRows = backupDb.prepare('SELECT count(*) as count FROM users').get() as { count: number };
      assert.ok(userRows.count >= 2, 'Backup DB should contain users created in test');
      backupDb.close();

      // Verify storage/sites/ was copied
      const copiedSiteConfig = path.join(backupResult.backupDir, 'sites', 'sample-shop', 'site-config.json');
      assert.ok(fs.existsSync(copiedSiteConfig), 'Sites files should be backed up');
    });

    it('retention prunes older backups to configured keep count (BACKUP_KEEP)', async () => {
      // Create 3 additional backups with different slugs
      await runBackup({
        rootDir: testDir,
        storageDir: testStorageDir,
        backupsDir: testBackupsDir,
        dbPath: testDbPath,
        sitesDir: testSitesDir,
        slug: '20261125-100002',
        keepCount: 2,
      });

      await runBackup({
        rootDir: testDir,
        storageDir: testStorageDir,
        backupsDir: testBackupsDir,
        dbPath: testDbPath,
        sitesDir: testSitesDir,
        slug: '20261125-100003',
        keepCount: 2,
      });

      const result = await runBackup({
        rootDir: testDir,
        storageDir: testStorageDir,
        backupsDir: testBackupsDir,
        dbPath: testDbPath,
        sitesDir: testSitesDir,
        slug: '20261125-100004',
        keepCount: 2,
      });

      assert.equal(result.success, true);

      // Verify only 2 newest backups remain in testBackupsDir
      const remainingFolders = fs
        .readdirSync(testBackupsDir, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
        .sort();

      assert.equal(remainingFolders.length, 2, 'Should prune to exactly 2 backups');
      assert.deepEqual(remainingFolders, ['20261125-100003', '20261125-100004']);
      assert.ok(!fs.existsSync(path.join(testBackupsDir, '20261125-100001')), 'Oldest backup 100001 was pruned');
      assert.ok(!fs.existsSync(path.join(testBackupsDir, '20261125-100002')), 'Older backup 100002 was pruned');
    });
  });

  describe('2. Restore Script (scripts/restore.mjs)', () => {
    it('refuses to restore without explicit --yes flag', async () => {
      const backupDir = path.join(testBackupsDir, '20261125-100004');

      await assert.rejects(
        async () => {
          await runRestore(backupDir, { yes: false });
        },
        (err: Error) => {
          assert.ok(err.message.includes('SAFETY CHECK REFUSAL'), 'Should trigger safety check refusal');
          assert.ok(err.message.includes('--yes'), 'Should mention --yes flag');
          return true;
        }
      );
    });

    it('refuses to restore an invalid backup with corrupted or missing manifest', async () => {
      const invalidDir = path.join(testDir, 'corrupt-backup');
      fs.mkdirSync(invalidDir, { recursive: true });

      assert.throws(
        () => validateBackup(invalidDir),
        (err: Error) => {
          assert.ok(err.message.includes('manifest.json is missing'));
          return true;
        }
      );

      fs.writeFileSync(path.join(invalidDir, 'manifest.json'), '{ not valid json', 'utf8');
      assert.throws(
        () => validateBackup(invalidDir),
        (err: Error) => {
          assert.ok(err.message.includes('corrupted'));
          return true;
        }
      );
    });

    it('restores database and sites cleanly when confirmed with --yes', async () => {
      const backupDir = path.join(testBackupsDir, '20261125-100004');

      // Mutate live database by inserting a temporary marker record
      const tempUser = store.findOrCreateUserByPhone('09120000000');
      assert.ok(store.getUserById(tempUser.id), 'Temporary user exists in live DB before restore');

      // Also create a file in storage/sites that should be overwritten or restored
      const canaryFile = path.join(testSitesDir, 'sample-shop', 'canary.txt');
      fs.writeFileSync(canaryFile, 'temporary canary file', 'utf8');

      // Perform restore
      closeDb(); // close live handle before file replacement

      const restoreResult = await runRestore(backupDir, {
        rootDir: testDir,
        storageDir: testStorageDir,
        dbPath: testDbPath,
        sitesDir: testSitesDir,
        yes: true,
      });

      assert.equal(restoreResult.success, true);
      assert.equal(restoreResult.restoredSites, true);

      // Reconnect to restored DB
      const restoredRepo = new SqliteRepository(testDbPath);
      (globalThis as any).__instasite_sqlite_store__ = new PersistentProjectStore(restoredRepo);

      // Verify mutated temporary user is gone (restored to backup state)
      assert.equal(store.getUserByPhone('09120000000'), null, 'Temporary user should not exist in restored DB');

      // Verify original seeded users exist
      assert.ok(store.getUserByPhone(adminPhone), 'Admin user exists in restored DB');
      assert.ok(store.getUserByPhone(regularPhone), 'Regular user exists in restored DB');

      // Verify sample-shop config exists
      const restoredConfig = path.join(testSitesDir, 'sample-shop', 'site-config.json');
      assert.ok(fs.existsSync(restoredConfig), 'Site config restored');
    });
  });

  describe('3. Admin Health Endpoint (GET /api/admin/health)', () => {
    it('Negative: Unauthenticated request returns 401 Unauthorized', async () => {
      const req = new Request('http://localhost:3000/api/admin/health');
      const res = await handleAdminHealthGet(req);
      assert.equal(res.status, 401);

      const json = await res.json();
      assert.equal(json.code, 'UNAUTHORIZED');
    });

    it('Negative: Authenticated non-admin request returns 403 Forbidden', async () => {
      const req = new Request('http://localhost:3000/api/admin/health', {
        headers: {
          authorization: `Bearer ${regularToken}`,
        },
      });
      const res = await handleAdminHealthGet(req);
      assert.equal(res.status, 403);

      const json = await res.json();
      assert.equal(json.code, 'FORBIDDEN');
    });

    it('Positive: Authenticated admin receives comprehensive system health payload', async () => {
      // Write some error logs to test error log retrieval
      logger.error('crawl', 'Instagram rate limit exceeded for test', new Error('HTTP 429'));
      logger.error('billing', 'Payment gateway connection timeout', new Error('ETIMEDOUT'));

      const req = new Request('http://localhost:3000/api/admin/health', {
        headers: {
          authorization: `Bearer ${adminToken}`,
        },
      });
      const res = await handleAdminHealthGet(req);
      assert.equal(res.status, 200);

      const payload = await res.json();
      assert.equal(payload.success, true);
      assert.equal(payload.status, 'healthy');

      // 1. Database reachable + table counts
      assert.equal(payload.database.reachable, true);
      assert.ok(typeof payload.database.tableCounts.users === 'number');
      assert.ok(typeof payload.database.tableCounts.projects === 'number');
      assert.ok(typeof payload.database.tableCounts.orders === 'number');
      assert.ok(payload.database.tableCounts.users >= 2);

      // 2. Storage writable
      assert.equal(payload.storage.writable, true);
      assert.ok(payload.storage.path);

      // 3. Last backup timestamp
      assert.ok(payload.backup.lastBackupTimestamp !== null);
      assert.ok(typeof payload.backup.lastBackupTimestamp === 'string');

      // 4. Recent error logs
      assert.ok(Array.isArray(payload.recentErrors));
      assert.ok(payload.recentErrors.length >= 2, 'Should include logged errors');
      const lastError = payload.recentErrors[payload.recentErrors.length - 1];
      assert.equal(lastError.level, 'error');
      assert.ok(lastError.message.includes('Payment gateway connection timeout'));
    });
  });
});
