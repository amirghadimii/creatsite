import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle, BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import * as schema from './schema.js';

let dbInstance: BetterSQLite3Database<typeof schema> | null = null;
let rawSqliteInstance: Database.Database | null = null;
let currentDbPath: string | null = null;

/**
 * Resolves the default path for the persistent SQLite database.
 */
export function resolveSqlitePath(customPath?: string): string {
  if (customPath) return customPath;
  if (process.env.SQLITE_DB_PATH) return process.env.SQLITE_DB_PATH;

  // Search for monorepo root storage directory
  let dir = process.cwd();
  for (let i = 0; i < 4; i++) {
    const candidate = path.join(dir, 'storage');
    if (fs.existsSync(candidate) || fs.existsSync(path.join(dir, 'pnpm-workspace.yaml'))) {
      return path.join(candidate, 'instasite.db');
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  return path.join(process.cwd(), 'storage', 'instasite.db');
}

/**
 * Ensures all required SQLite tables and migration columns exist.
 */
function initializeTables(sqlite: Database.Database): void {
  // 1. Pragmas for high concurrency & integrity
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');

  // 2. DDL for users, sessions, otp_codes, projects, crawl_cache, leads, bookings
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      phone TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS otp_codes (
      id TEXT PRIMARY KEY,
      phone TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      consumed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      handle TEXT NOT NULL,
      subdomain TEXT NOT NULL UNIQUE,
      custom_domain TEXT,
      tier TEXT NOT NULL DEFAULT 'fast',
      config_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      owner_user_id TEXT
    );

    CREATE TABLE IF NOT EXISTS crawl_cache (
      handle TEXT PRIMARY KEY,
      raw_data_json TEXT NOT NULL,
      assets_manifest_json TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS leads (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      handle TEXT NOT NULL,
      owner_name TEXT,
      owner_phone TEXT NOT NULL,
      requested_action TEXT NOT NULL,
      desired_domain TEXT,
      temperature TEXT NOT NULL DEFAULT 'warm',
      notes TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS booking_submissions (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      selected_service TEXT NOT NULL,
      preferred_time TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      project_id TEXT NOT NULL REFERENCES projects(id),
      plan_id TEXT NOT NULL,
      amount_toman INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending_payment',
      gateway TEXT,
      gateway_authority TEXT,
      gateway_ref_id TEXT,
      error_message TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      paid_at TEXT,
      expires_at TEXT
    );

    CREATE TABLE IF NOT EXISTS entitlements (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      project_id TEXT NOT NULL REFERENCES projects(id),
      plan_id TEXT NOT NULL,
      order_id TEXT NOT NULL REFERENCES orders(id),
      status TEXT NOT NULL DEFAULT 'active',
      features_json TEXT NOT NULL,
      starts_at TEXT NOT NULL,
      expires_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_projects_owner ON projects(owner_user_id);
    CREATE INDEX IF NOT EXISTS idx_projects_handle ON projects(handle);
    CREATE INDEX IF NOT EXISTS idx_projects_subdomain ON projects(subdomain);
    CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_otp_phone ON otp_codes(phone);
    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
    CREATE INDEX IF NOT EXISTS idx_orders_project ON orders(project_id);
    CREATE INDEX IF NOT EXISTS idx_orders_authority ON orders(gateway_authority);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_entitlements_project ON entitlements(project_id);
    CREATE INDEX IF NOT EXISTS idx_entitlements_user ON entitlements(user_id);
    CREATE INDEX IF NOT EXISTS idx_entitlements_status ON entitlements(status);
  `);

  // 3. Backward-compatibility: ensure owner_user_id column exists if table was created in earlier tasks
  const projectCols = sqlite.pragma('table_info(projects)') as Array<{ name: string }>;
  const hasOwnerCol = projectCols.some((c) => c.name === 'owner_user_id');
  if (!hasOwnerCol) {
    sqlite.exec('ALTER TABLE projects ADD COLUMN owner_user_id TEXT;');
  }
}

/**
 * Returns raw better-sqlite3 database connection instance.
 */
export function getRawSqlite(dbPath?: string): Database.Database {
  const targetPath = resolveSqlitePath(dbPath);

  if (rawSqliteInstance && currentDbPath === targetPath) {
    return rawSqliteInstance;
  }

  // Ensure parent directory exists
  if (targetPath !== ':memory:') {
    const parentDir = path.dirname(targetPath);
    if (!fs.existsSync(parentDir)) {
      fs.mkdirSync(parentDir, { recursive: true });
    }
  }

  const sqlite = new Database(targetPath);
  initializeTables(sqlite);

  rawSqliteInstance = sqlite;
  currentDbPath = targetPath;
  dbInstance = drizzle(sqlite, { schema });

  return sqlite;
}

/**
 * Returns Drizzle ORM client connected to better-sqlite3.
 */
export function getDb(dbPath?: string): BetterSQLite3Database<typeof schema> {
  const targetPath = resolveSqlitePath(dbPath);
  if (dbInstance && currentDbPath === targetPath) {
    return dbInstance;
  }
  getRawSqlite(targetPath);
  return dbInstance!;
}

/**
 * Closes current active DB connection (useful for test resets).
 */
export function closeDb(): void {
  if (rawSqliteInstance) {
    try {
      rawSqliteInstance.close();
    } catch {
      // ignore
    }
    rawSqliteInstance = null;
    dbInstance = null;
    currentDbPath = null;
  }
}

export interface DatabaseHealthResult {
  reachable: boolean;
  tableCounts: Record<string, number>;
  error?: string;
}

/**
 * Checks database reachability and returns table record counts.
 */
export function checkDatabaseHealth(dbPath?: string): DatabaseHealthResult {
  try {
    const sqlite = getRawSqlite(dbPath);
    // Simple reachability check
    sqlite.prepare('SELECT 1').get();

    const tables = [
      'users',
      'sessions',
      'otp_codes',
      'projects',
      'crawl_cache',
      'leads',
      'booking_submissions',
      'orders',
      'entitlements',
    ];

    const tableCounts: Record<string, number> = {};
    for (const table of tables) {
      try {
        const row = sqlite.prepare(`SELECT count(*) as count FROM ${table}`).get() as { count: number };
        tableCounts[table] = row ? row.count : 0;
      } catch {
        tableCounts[table] = 0;
      }
    }

    return {
      reachable: true,
      tableCounts,
    };
  } catch (err: any) {
    return {
      reachable: false,
      tableCounts: {},
      error: err?.message || 'Database connection error',
    };
  }
}
