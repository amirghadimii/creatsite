import fs from 'node:fs';
import path from 'node:path';

export type LogLevel = 'info' | 'warn' | 'error' | 'debug';

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  scope: string;
  message: string;
  error?: string | null;
  stack?: string | null;
  meta?: Record<string, any>;
}

let customLogDirectory: string | null = null;

/**
 * Overrides the default log directory (useful for tests).
 */
export function setLogDirectory(dir: string | null): void {
  customLogDirectory = dir;
}

/**
 * Resolves the directory where application logs are stored.
 */
export function resolveLogDir(): string {
  if (customLogDirectory) return customLogDirectory;
  if (process.env.LOG_DIR) return path.resolve(process.env.LOG_DIR);

  // Search upward for monorepo root
  let dir = process.cwd();
  for (let i = 0; i < 4; i++) {
    if (fs.existsSync(path.join(dir, 'pnpm-workspace.yaml'))) {
      return path.join(dir, 'logs');
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  return path.join(process.cwd(), 'logs');
}

/**
 * Checks if the existing app.log belongs to a previous calendar day and rotates it if necessary.
 */
export function checkAndRotateDailyLog(logDir: string, nowDate = new Date()): void {
  const activeLogPath = path.join(logDir, 'app.log');
  if (!fs.existsSync(activeLogPath)) return;

  try {
    const stat = fs.statSync(activeLogPath);
    if (stat.size === 0) return;

    const fileDateStr = stat.mtime.toISOString().slice(0, 10); // YYYY-MM-DD
    const currentDateStr = nowDate.toISOString().slice(0, 10);

    if (fileDateStr !== currentDateStr) {
      const rotatedPath = path.join(logDir, `app-${fileDateStr}.log`);
      // If rotated destination already exists, append or find next available suffix
      if (!fs.existsSync(rotatedPath)) {
        fs.renameSync(activeLogPath, rotatedPath);
      } else {
        const timestampSuffix = stat.mtime.toISOString().replace(/[:.]/g, '-');
        fs.renameSync(activeLogPath, path.join(logDir, `app-${timestampSuffix}.log`));
      }
    }
  } catch {
    // Non-fatal: continue logging even if rotation check encounters filesystem issue
  }
}

/**
 * Appends a structured JSON line entry to logs/app.log with daily rotation check.
 */
export function writeLogEntry(entry: LogEntry): void {
  const logDir = resolveLogDir();
  try {
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }

    checkAndRotateDailyLog(logDir);

    const activeLogPath = path.join(logDir, 'app.log');
    const line = JSON.stringify(entry) + '\n';
    fs.appendFileSync(activeLogPath, line, 'utf8');
  } catch (err) {
    // Fallback to console in catastrophic write failures
    // eslint-disable-next-line no-console
    console.error('[logger fallback]', entry.message, err);
  }
}

function normalizeError(err: unknown): { error: string; stack?: string } | null {
  if (!err) return null;
  if (err instanceof Error) {
    return {
      error: err.message,
      stack: err.stack,
    };
  }
  if (typeof err === 'string') {
    return { error: err };
  }
  try {
    return { error: JSON.stringify(err) };
  } catch {
    return { error: String(err) };
  }
}

export const logger = {
  info(scope: string, message: string, meta?: Record<string, any>): void {
    writeLogEntry({
      timestamp: new Date().toISOString(),
      level: 'info',
      scope,
      message,
      meta,
    });
  },

  warn(scope: string, message: string, errOrMeta?: unknown): void {
    let errorInfo: { error: string; stack?: string } | null = null;
    let meta: Record<string, any> | undefined;

    if (errOrMeta instanceof Error || typeof errOrMeta === 'string') {
      errorInfo = normalizeError(errOrMeta);
    } else if (errOrMeta && typeof errOrMeta === 'object') {
      meta = errOrMeta as Record<string, any>;
    }

    writeLogEntry({
      timestamp: new Date().toISOString(),
      level: 'warn',
      scope,
      message,
      error: errorInfo?.error,
      stack: errorInfo?.stack,
      meta,
    });
  },

  error(scope: string, message: string, err?: unknown, meta?: Record<string, any>): void {
    const errorInfo = normalizeError(err);
    writeLogEntry({
      timestamp: new Date().toISOString(),
      level: 'error',
      scope,
      message,
      error: errorInfo?.error,
      stack: errorInfo?.stack,
      meta,
    });
  },

  debug(scope: string, message: string, meta?: Record<string, any>): void {
    writeLogEntry({
      timestamp: new Date().toISOString(),
      level: 'debug',
      scope,
      message,
      meta,
    });
  },
};

/**
 * Reads the latest error-level log entries from logs/app.log and rotated logs (up to limit).
 */
export function readRecentErrorLogs(limit = 20, customDir?: string): LogEntry[] {
  const logDir = customDir || resolveLogDir();
  if (!fs.existsSync(logDir)) return [];

  const errorEntries: LogEntry[] = [];

  const parseFileForErrors = (filePath: string): LogEntry[] => {
    if (!fs.existsSync(filePath)) return [];
    try {
      const content = fs.readFileSync(filePath, 'utf8');
      const lines = content.split('\n');
      const results: LogEntry[] = [];
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const parsed = JSON.parse(trimmed) as LogEntry;
          if (parsed && parsed.level === 'error') {
            results.push(parsed);
          }
        } catch {
          // ignore corrupted lines
        }
      }
      return results;
    } catch {
      return [];
    }
  };

  // 1. Read active app.log
  const activeLog = path.join(logDir, 'app.log');
  const activeErrors = parseFileForErrors(activeLog);
  errorEntries.push(...activeErrors);

  // 2. If we need more entries, scan rotated log files app-*.log sorted newest first
  if (errorEntries.length < limit) {
    try {
      const files = fs
        .readdirSync(logDir)
        .filter((f) => f.startsWith('app-') && f.endsWith('.log'))
        .sort()
        .reverse();

      for (const file of files) {
        if (errorEntries.length >= limit) break;
        const rotatedErrors = parseFileForErrors(path.join(logDir, file));
        // Prepend rotated errors since they are older than active app.log
        errorEntries.unshift(...rotatedErrors);
      }
    } catch {
      // non-fatal
    }
  }

  // Return the most recent `limit` error entries (newest last or slice)
  if (errorEntries.length > limit) {
    return errorEntries.slice(errorEntries.length - limit);
  }

  return errorEntries;
}
