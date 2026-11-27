import { NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';
import {
  checkDatabaseHealth,
  readRecentErrorLogs,
} from '@instasite/shared';
import { getCorsHeaders } from '../../../../lib/auth';
import { verifyAdminSession } from '../../../../lib/admin-auth';

function findProjectRoot(): string {
  let dir = process.cwd();
  for (let i = 0; i < 5; i++) {
    if (fs.existsSync(path.join(dir, 'pnpm-workspace.yaml'))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}

function resolveStorageDir(): string {
  if (process.env.STORAGE_BASE_DIR) {
    const customSites = path.resolve(process.env.STORAGE_BASE_DIR);
    return path.dirname(customSites); // base storage dir
  }
  const root = findProjectRoot();
  return path.join(root, 'storage');
}

function resolveBackupsDir(): string {
  if (process.env.BACKUPS_DIR) {
    return path.resolve(process.env.BACKUPS_DIR);
  }
  const root = findProjectRoot();
  return path.join(root, 'backups');
}

/**
 * Probes whether the storage directory is currently writable by writing and deleting a test probe file.
 */
function checkStorageWritable(): { writable: boolean; path: string; error?: string } {
  const storageDir = resolveStorageDir();
  try {
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true });
    }
    const probeFile = path.join(storageDir, `.health-probe-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    fs.writeFileSync(probeFile, 'health-probe', 'utf8');
    fs.unlinkSync(probeFile);
    return {
      writable: true,
      path: storageDir,
    };
  } catch (err: any) {
    return {
      writable: false,
      path: storageDir,
      error: err?.message || 'Failed writing to storage directory',
    };
  }
}

/**
 * Scans the backups directory and returns the timestamp of the latest backup (or null if none exist).
 */
function getLastBackupTimestamp(): string | null {
  const backupsDir = resolveBackupsDir();
  if (!fs.existsSync(backupsDir)) return null;

  try {
    const folders = fs
      .readdirSync(backupsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort()
      .reverse(); // Newest YYYYMMDD-HHmmss first

    for (const folder of folders) {
      const manifestPath = path.join(backupsDir, folder, 'manifest.json');
      if (fs.existsSync(manifestPath)) {
        try {
          const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
          if (manifest && manifest.timestamp) {
            return manifest.timestamp;
          }
        } catch {
          // ignore corrupted manifests and continue searching
        }
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

export async function GET(request: Request) {
  const corsHeaders = getCorsHeaders(request);
  const adminAuth = verifyAdminSession(request);

  if (!adminAuth.authorized) {
    return NextResponse.json(
      { error: adminAuth.error, code: adminAuth.status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN' },
      { status: adminAuth.status, headers: corsHeaders }
    );
  }

  // 1. DB Reachable + table counts
  const dbHealth = checkDatabaseHealth();

  // 2. Storage writable check
  const storageHealth = checkStorageWritable();

  // 3. Last backup timestamp
  const lastBackupTimestamp = getLastBackupTimestamp();

  // 4. Last 20 error-level log lines
  const recentErrors = readRecentErrorLogs(20);

  const isHealthy = dbHealth.reachable && storageHealth.writable;

  return NextResponse.json(
    {
      success: true,
      status: isHealthy ? 'healthy' : 'degraded',
      timestamp: new Date().toISOString(),
      database: {
        reachable: dbHealth.reachable,
        tableCounts: dbHealth.tableCounts,
        ...(dbHealth.error ? { error: dbHealth.error } : {}),
      },
      storage: {
        writable: storageHealth.writable,
        path: storageHealth.path,
        ...(storageHealth.error ? { error: storageHealth.error } : {}),
      },
      backup: {
        lastBackupTimestamp,
      },
      recentErrors,
    },
    { status: 200, headers: corsHeaders }
  );
}
