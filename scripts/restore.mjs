#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

function findProjectRoot(startDir = process.cwd()) {
  let dir = startDir;
  for (let i = 0; i < 5; i++) {
    if (fs.existsSync(path.join(dir, 'pnpm-workspace.yaml')) || fs.existsSync(path.join(dir, 'package.json'))) {
      const pkgPath = path.join(dir, 'package.json');
      if (fs.existsSync(pkgPath)) {
        try {
          const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
          if (pkg.name === 'instasite-monorepo') return dir;
        } catch {}
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}

/**
 * Validates a backup directory and its manifest.json.
 */
export function validateBackup(backupDir) {
  if (!fs.existsSync(backupDir)) {
    throw new Error(`Backup folder not found: "${backupDir}"`);
  }

  const manifestPath = path.join(backupDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Invalid backup: manifest.json is missing in "${backupDir}"`);
  }

  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (err) {
    throw new Error(`Invalid backup: manifest.json is corrupted (${err.message})`);
  }

  if (!manifest.timestamp || !manifest.appVersion) {
    throw new Error('Invalid backup: manifest.json is missing required fields (timestamp, appVersion)');
  }

  const dbFileName = manifest.db?.filename || 'instasite.db';
  const backupDbPath = path.join(backupDir, dbFileName);
  if (!fs.existsSync(backupDbPath)) {
    throw new Error(`Invalid backup: database file "${dbFileName}" is missing from backup directory`);
  }

  // Verify that the backup DB can be opened and passes quick_check
  try {
    const testDb = new Database(backupDbPath, { readonly: true, fileMustExist: true });
    const checkResult = testDb.pragma('quick_check');
    testDb.close();
    if (checkResult && checkResult[0] && checkResult[0].quick_check !== 'ok') {
      throw new Error(`Database integrity check failed: ${checkResult[0].quick_check}`);
    }
  } catch (dbErr) {
    throw new Error(`Invalid backup: database integrity check failed (${dbErr.message})`);
  }

  return manifest;
}

/**
 * Restores the database and sites directory from a backup folder.
 * Refuses to run unless `yes: true` is explicitly provided.
 */
export async function runRestore(backupDir, options = {}) {
  const isConfirmed = options.yes === true;
  if (!isConfirmed) {
    throw new Error(
      'SAFETY CHECK REFUSAL: Refusing to restore without an explicit --yes confirmation flag. ' +
      'Restoring overwrites current production database and site files. ' +
      'Run with: node scripts/restore.mjs <backup-folder> --yes'
    );
  }

  const rootDir = options.rootDir || findProjectRoot();
  const storageDir = options.storageDir || path.join(rootDir, 'storage');
  const targetDbPath = options.dbPath || path.join(storageDir, 'instasite.db');
  const targetSitesDir = options.sitesDir || path.join(storageDir, 'sites');

  const resolvedBackupDir = path.isAbsolute(backupDir)
    ? backupDir
    : path.resolve(rootDir, backupDir);

  // 1. Validate manifest and DB integrity
  const manifest = validateBackup(resolvedBackupDir);

  // 2. Ensure target storage directory exists
  if (!fs.existsSync(storageDir)) {
    fs.mkdirSync(storageDir, { recursive: true });
  }

  // 3. Remove stale WAL & SHM files from target if present
  const walPath = `${targetDbPath}-wal`;
  const shmPath = `${targetDbPath}-shm`;
  if (fs.existsSync(walPath)) {
    try { fs.unlinkSync(walPath); } catch {}
  }
  if (fs.existsSync(shmPath)) {
    try { fs.unlinkSync(shmPath); } catch {}
  }

  // 4. Restore SQLite DB file
  const dbFileName = manifest.db?.filename || 'instasite.db';
  const backupDbPath = path.join(resolvedBackupDir, dbFileName);
  fs.copyFileSync(backupDbPath, targetDbPath);

  // 5. Restore storage/sites directory
  const backupSitesDir = path.join(resolvedBackupDir, 'sites');
  let restoredSites = false;
  if (fs.existsSync(backupSitesDir)) {
    if (!fs.existsSync(targetSitesDir)) {
      fs.mkdirSync(targetSitesDir, { recursive: true });
    }
    fs.cpSync(backupSitesDir, targetSitesDir, { recursive: true });
    restoredSites = true;
  }

  return {
    success: true,
    restoredFrom: resolvedBackupDir,
    manifest,
    targetDbPath,
    targetSitesDir,
    restoredSites,
  };
}

// CLI entry point
const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  const args = process.argv.slice(2);
  const yesFlag = args.includes('--yes') || args.includes('-y');
  const targetArg = args.find((a) => !a.startsWith('-'));

  if (!targetArg) {
    // eslint-disable-next-line no-console
    console.error('Usage: node scripts/restore.mjs <backup-folder-path> --yes');
    process.exit(1);
  }

  runRestore(targetArg, { yes: yesFlag })
    .then((result) => {
      // eslint-disable-next-line no-console
      console.log(`[restore] Restore completed successfully:`);
      // eslint-disable-next-line no-console
      console.log(`  Restored from: ${result.restoredFrom}`);
      // eslint-disable-next-line no-console
      console.log(`  Backup timestamp: ${result.manifest.timestamp}`);
      // eslint-disable-next-line no-console
      console.log(`  App version: ${result.manifest.appVersion}`);
      // eslint-disable-next-line no-console
      console.log(`  Database restored to: ${result.targetDbPath}`);
      if (result.restoredSites) {
        // eslint-disable-next-line no-console
        console.log(`  Sites folder restored to: ${result.targetSitesDir}`);
      }
      process.exit(0);
    })
    .catch((err) => {
      // eslint-disable-next-line no-console
      console.error(`[restore] ${err.message}`);
      process.exit(1);
    });
}
