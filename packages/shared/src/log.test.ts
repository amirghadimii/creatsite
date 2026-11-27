import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {
  logger,
  setLogDirectory,
  readRecentErrorLogs,
  checkAndRotateDailyLog,
  LogEntry,
} from './log.js';

test('Shared Structured Logger Tests', async (t) => {
  const tmpLogDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instasite-log-test-'));
  setLogDirectory(tmpLogDir);

  t.after(() => {
    setLogDirectory(null);
    try {
      fs.rmSync(tmpLogDir, { recursive: true, force: true });
    } catch {}
  });

  await t.test('writes structured JSON lines to app.log with required fields', () => {
    logger.info('test-scope', 'Info message', { foo: 'bar' });
    logger.warn('test-scope', 'Warning message');
    logger.error('crawl', 'Crawling failed', new Error('Target unreachable'));
    logger.debug('test-scope', 'Debug log');

    const logFile = path.join(tmpLogDir, 'app.log');
    assert.ok(fs.existsSync(logFile), 'app.log should be created');

    const content = fs.readFileSync(logFile, 'utf8');
    const lines = content.trim().split('\n');
    assert.equal(lines.length, 4, 'Should have written exactly 4 lines');

    const parsed: LogEntry[] = lines.map((l) => JSON.parse(l));

    // 1. Info entry
    assert.equal(parsed[0].level, 'info');
    assert.equal(parsed[0].scope, 'test-scope');
    assert.equal(parsed[0].message, 'Info message');
    assert.deepEqual(parsed[0].meta, { foo: 'bar' });
    assert.ok(parsed[0].timestamp, 'Should have ISO timestamp');

    // 2. Warn entry
    assert.equal(parsed[1].level, 'warn');
    assert.equal(parsed[1].message, 'Warning message');

    // 3. Error entry with Error object
    assert.equal(parsed[2].level, 'error');
    assert.equal(parsed[2].scope, 'crawl');
    assert.equal(parsed[2].message, 'Crawling failed');
    assert.equal(parsed[2].error, 'Target unreachable');
    assert.ok(parsed[2].stack && parsed[2].stack.includes('Target unreachable'), 'Should include error stack');

    // 4. Debug entry
    assert.equal(parsed[3].level, 'debug');
    assert.equal(parsed[3].message, 'Debug log');
  });

  await t.test('rotates daily log when date advances', () => {
    const activeLogPath = path.join(tmpLogDir, 'app.log');
    assert.ok(fs.existsSync(activeLogPath));

    // Manually set mtime of app.log to yesterday (2 days ago)
    const pastDate = new Date(Date.now() - 48 * 3600 * 1000);
    fs.utimesSync(activeLogPath, pastDate, pastDate);

    // Call checkAndRotateDailyLog for "today"
    const today = new Date();
    checkAndRotateDailyLog(tmpLogDir, today);

    const pastDateStr = pastDate.toISOString().slice(0, 10);
    const expectedRotatedFile = path.join(tmpLogDir, `app-${pastDateStr}.log`);

    assert.ok(
      fs.existsSync(expectedRotatedFile),
      `Previous log should be rotated to app-${pastDateStr}.log`
    );
    assert.ok(!fs.existsSync(activeLogPath), 'Old active app.log should have been moved');

    // Now write a new log entry
    logger.info('new-day', 'Welcome to the new day');
    assert.ok(fs.existsSync(activeLogPath), 'Fresh app.log should be created');
  });

  await t.test('readRecentErrorLogs retrieves the last 20 error entries across active and rotated logs', () => {
    // Write 25 error entries
    for (let i = 1; i <= 25; i++) {
      logger.error('system', `Error occurrence #${i}`);
    }

    const errors = readRecentErrorLogs(20, tmpLogDir);
    assert.equal(errors.length, 20, 'Should return at most 20 errors');

    // Last error returned should be #25
    assert.equal(errors[errors.length - 1].message, 'Error occurrence #25');
    // First of the 20 should be #6
    assert.equal(errors[0].message, 'Error occurrence #6');

    // Ensure all returned entries have level === 'error'
    for (const entry of errors) {
      assert.equal(entry.level, 'error');
    }
  });
});
