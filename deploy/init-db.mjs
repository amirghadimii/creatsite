#!/usr/bin/env node
/**
 * Instasite Production Database Initialization & Migration Script (Standalone ESM)
 *
 * Runs with standard Node.js without requiring tsx in production.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getRawSqlite, resolveSqlitePath } from '../packages/shared/dist/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function main() {
  console.log('--- Instasite Database Migration & Verification ---');
  
  const dbPath = resolveSqlitePath();
  console.log(`Database path: ${dbPath}`);

  // Ensure storage directories exist
  const parentDir = path.dirname(dbPath);
  if (!fs.existsSync(parentDir)) {
    fs.mkdirSync(parentDir, { recursive: true });
    console.log(`Created database directory: ${parentDir}`);
  }

  const logsDir = path.join(parentDir, 'logs');
  if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
  }

  // Initialize DB and trigger migrations
  const sqlite = getRawSqlite(dbPath);

  // Check WAL mode
  const journalModePragma = sqlite.pragma('journal_mode');
  const mode = journalModePragma?.[0]?.journal_mode || 'unknown';
  console.log(`SQLite journal mode: ${mode}`);

  // Check foreign keys
  const foreignKeysPragma = sqlite.pragma('foreign_keys');
  const fkActive = foreignKeysPragma?.[0]?.foreign_keys === 1;
  console.log(`SQLite foreign keys active: ${fkActive}`);

  // Required tables
  const expectedTables = [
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

  const existingTables = sqlite.prepare(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';"
  ).all().map((row) => row.name);

  console.log(`Existing tables (${existingTables.length}): ${existingTables.join(', ')}`);

  const missingTables = expectedTables.filter((t) => !existingTables.includes(t));
  if (missingTables.length > 0) {
    console.error(`ERROR: Missing required tables: ${missingTables.join(', ')}`);
    process.exit(1);
  }

  // Row counts summary
  console.log('Table records summary:');
  for (const table of expectedTables) {
    const countRow = sqlite.prepare(`SELECT count(*) as count FROM ${table};`).get();
    console.log(`  - ${table}: ${countRow.count} rows`);
  }

  console.log('✓ Database initialization & verification complete. Status: HEALTHY');
}

main();
