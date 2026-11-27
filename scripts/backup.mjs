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

function formatTimestampSlug(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const YYYY = date.getFullYear();
  const MM = pad(date.getMonth() + 1);
  const DD = pad(date.getDate());
  const HH = pad(date.getHours());
  const mm = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  return `${YYYY}${MM}${DD}-${HH}${mm}${ss}`;
}

function countFilesInDir(dirPath) {
  if (!fs.existsSync(dirPath)) return 0;
  let count = 0;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      count += countFilesInDir(fullPath);
    } else {
      count++;
    }
  }
  return count;
}

/**
 * Creates a timestamped backup of the SQLite database and storage/sites directory.
 */
export async function runBackup(options = {}) {
  const rootDir = options.rootDir || findProjectRoot();
  const storageDir = options.storageDir || path.join(rootDir, 'storage');
  const backupsDir = options.backupsDir || path.join(rootDir, 'backups');
  const srcDbPath = options.dbPath || path.join(storageDir, 'instasite.db');
  const srcSitesDir = options.sitesDir || path.join(storageDir, 'sites');
  const now = options.date || new Date();
  const slug = options.slug || formatTimestampSlug(now);
  const targetBackupDir = path.join(backupsDir, slug);

  // Read app version from root package.json
  let appVersion = '1.0.0';
  const rootPkgPath = path.join(rootDir, 'package.json');
  if (fs.existsSync(rootPkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(rootPkgPath, 'utf8'));
      if (pkg.version) appVersion = pkg.version;
    } catch {}
  }

  // Ensure target backup directory exists
  fs.mkdirSync(targetBackupDir, { recursive: true });

  // 1. Consistent SQLite DB backup via better-sqlite3 Online Backup API
  const destDbPath = path.join(targetBackupDir, 'instasite.db');
  let dbSize = 0;

  if (fs.existsSync(srcDbPath)) {
    const db = new Database(srcDbPath, { readonly: true, fileMustExist: true });
    try {
      await db.backup(destDbPath);
    } finally {
      db.close();
    }
    const stat = fs.statSync(destDbPath);
    dbSize = stat.size;
  } else {
    // If DB does not exist yet (e.g. clean test), create an empty initialized DB
    const db = new Database(destDbPath);
    db.exec('CREATE TABLE IF NOT EXISTS _meta (created_at TEXT);');
    db.close();
    const stat = fs.statSync(destDbPath);
    dbSize = stat.size;
  }

  // 2. Copy storage/sites directory
  let sitesCount = 0;
  const destSitesDir = path.join(targetBackupDir, 'sites');
  if (fs.existsSync(srcSitesDir)) {
    fs.cpSync(srcSitesDir, destSitesDir, { recursive: true });
    sitesCount = countFilesInDir(destSitesDir);
  } else {
    fs.mkdirSync(destSitesDir, { recursive: true });
  }

  // 3. Generate manifest.json
  const totalFiles = sitesCount + 1 /* db */ + 1 /* manifest */;
  const manifest = {
    timestamp: now.toISOString(),
    folder: slug,
    appVersion,
    db: {
      filename: 'instasite.db',
      sizeBytes: dbSize,
    },
    fileCounts: {
      total: totalFiles,
      sites: sitesCount,
      db: 1,
      manifest: 1,
    },
  };

  const manifestPath = path.join(targetBackupDir, 'manifest.json');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');

  // 4. Retention: keep newest N backups (default 14 or BACKUP_KEEP env)
  const keepCountRaw = options.keepCount ?? process.env.BACKUP_KEEP ?? 14;
  const keepCount = Math.max(1, parseInt(String(keepCountRaw), 10) || 14);

  let prunedCount = 0;
  if (fs.existsSync(backupsDir)) {
    const existingFolders = fs
      .readdirSync(backupsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .filter((name) => fs.existsSync(path.join(backupsDir, name, 'manifest.json')))
      .sort() // lexicographical sort for YYYYMMDD-HHmmss sorts chronologically
      .reverse(); // newest first

    if (existingFolders.length > keepCount) {
      const foldersToDelete = existingFolders.slice(keepCount);
      for (const folder of foldersToDelete) {
        const fullPath = path.join(backupsDir, folder);
        try {
          fs.rmSync(fullPath, { recursive: true, force: true });
          prunedCount++;
        } catch (err) {
          // eslint-disable-next-line no-console
          console.warn(`[backup] Warning: Could not delete old backup ${folder}:`, err);
        }
      }
    }
  }

  return {
    success: true,
    backupDir: targetBackupDir,
    slug,
    manifest,
    prunedCount,
  };
}

// CLI entry point
const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  runBackup()
    .then((result) => {
      // eslint-disable-next-line no-console
      console.log(`[backup] Backup created successfully:`);
      // eslint-disable-next-line no-console
      console.log(`  Path: ${result.backupDir}`);
      // eslint-disable-next-line no-console
      console.log(`  Timestamp: ${result.manifest.timestamp}`);
      // eslint-disable-next-line no-console
      console.log(`  App Version: ${result.manifest.appVersion}`);
      // eslint-disable-next-line no-console
      console.log(`  DB Size: ${result.manifest.db.sizeBytes} bytes`);
      // eslint-disable-next-line no-console
      console.log(`  Sites files: ${result.manifest.fileCounts.sites}`);
      if (result.prunedCount > 0) {
        // eslint-disable-next-line no-console
        console.log(`  Retention pruned: ${result.prunedCount} older backup(s)`);
      }
      process.exit(0);
    })
    .catch((err) => {
      // eslint-disable-next-line no-console
      console.error('[backup] Backup failed:', err);
      process.exit(1);
    });
}
