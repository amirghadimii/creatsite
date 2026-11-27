import fs from 'node:fs';
import path from 'node:path';

export interface OutboxEntry {
  id: string;
  phone: string;
  code: string;
  sentAt: string;
}

export interface SmsSendResult {
  success: boolean;
  messageId?: string;
}

export interface SmsSender {
  readonly providerName: string;
  sendOtp(phone: string, code: string): Promise<SmsSendResult>;
}

/**
 * Dev / Test Outbox SMS Sender.
 * Writes OTP codes to a local outbox file (storage/sms-outbox.json) so tests and local dev
 * can inspect generated codes without sending real SMS messages.
 */
export class DevOutboxSmsSender implements SmsSender {
  readonly providerName = 'dev-outbox';
  private outboxFilePath: string;
  private memoryOutbox: OutboxEntry[] = [];

  constructor(customPath?: string) {
    if (customPath) {
      this.outboxFilePath = customPath;
    } else if (process.env.SMS_OUTBOX_PATH) {
      this.outboxFilePath = process.env.SMS_OUTBOX_PATH;
    } else {
      const storageDir = process.env.STORAGE_BASE_DIR || path.join(process.cwd(), 'storage');
      this.outboxFilePath = path.join(storageDir, 'sms-outbox.json');
    }
  }

  getOutboxFilePath(): string {
    return this.outboxFilePath;
  }

  async sendOtp(phone: string, code: string): Promise<SmsSendResult> {
    const entry: OutboxEntry = {
      id: `outbox_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      phone,
      code,
      sentAt: new Date().toISOString(),
    };

    this.memoryOutbox.push(entry);

    try {
      const dir = path.dirname(this.outboxFilePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      let existing: OutboxEntry[] = [];
      if (fs.existsSync(this.outboxFilePath)) {
        try {
          const raw = fs.readFileSync(this.outboxFilePath, 'utf-8');
          existing = JSON.parse(raw);
          if (!Array.isArray(existing)) existing = [];
        } catch {
          existing = [];
        }
      }

      existing.push(entry);
      fs.writeFileSync(this.outboxFilePath, JSON.stringify(existing, null, 2), 'utf-8');
    } catch (err: any) {
      // If filesystem write fails in restricted test environment, memory store still has it
      console.warn(`[DevOutboxSmsSender] Notice: could not write to ${this.outboxFilePath}: ${err.message}`);
    }

    return { success: true, messageId: entry.id };
  }

  getLatestCode(phone?: string): string | null {
    // 1. Check disk file first
    try {
      if (fs.existsSync(this.outboxFilePath)) {
        const raw = fs.readFileSync(this.outboxFilePath, 'utf-8');
        const list: OutboxEntry[] = JSON.parse(raw);
        if (Array.isArray(list) && list.length > 0) {
          if (!phone) {
            return list[list.length - 1].code;
          }
          const matches = list.filter((e) => e.phone === phone);
          if (matches.length > 0) {
            return matches[matches.length - 1].code;
          }
        }
      }
    } catch {
      // fallback to memory
    }

    // 2. Fallback to memory
    if (this.memoryOutbox.length > 0) {
      if (!phone) {
        return this.memoryOutbox[this.memoryOutbox.length - 1].code;
      }
      const matches = this.memoryOutbox.filter((e) => e.phone === phone);
      if (matches.length > 0) {
        return matches[matches.length - 1].code;
      }
    }

    return null;
  }

  getOutbox(): OutboxEntry[] {
    try {
      if (fs.existsSync(this.outboxFilePath)) {
        const raw = fs.readFileSync(this.outboxFilePath, 'utf-8');
        return JSON.parse(raw);
      }
    } catch {
      // fallback
    }
    return [...this.memoryOutbox];
  }

  clear(): void {
    this.memoryOutbox = [];
    try {
      if (fs.existsSync(this.outboxFilePath)) {
        fs.unlinkSync(this.outboxFilePath);
      }
    } catch {
      // ignore
    }
  }
}

/**
 * Production SMS Sender.
 * Reads SMS_PROVIDER from environment.
 * If not configured, FAILS LOUDLY with 'SMS provider not configured'.
 * Never pretends an SMS was sent when it wasn't.
 * Never logs OTP codes in production mode.
 */
export class ProductionSmsSender implements SmsSender {
  readonly providerName: string;

  constructor() {
    this.providerName = process.env.SMS_PROVIDER || '';
  }

  async sendOtp(phone: string, code: string): Promise<SmsSendResult> {
    const provider = process.env.SMS_PROVIDER;
    if (!provider || provider.trim() === '') {
      throw new Error('SMS provider not configured');
    }

    if (provider === 'kavenegar') {
      const apiKey = process.env.KAVENEGAR_API_KEY;
      if (!apiKey) {
        throw new Error('Kavenegar SMS provider configured, but KAVENEGAR_API_KEY is not set');
      }

      // Live provider call in production (Kavenegar lookup / verify pattern)
      const template = process.env.KAVENEGAR_OTP_TEMPLATE || 'verify';
      const url = `https://api.kavenegar.com/v1/${encodeURIComponent(apiKey)}/verify/lookup.json`;

      const params = new URLSearchParams({
        receptor: phone,
        token: code,
        template,
      });

      const response = await fetch(`${url}?${params.toString()}`, { method: 'GET' });
      if (!response.ok) {
        const text = await response.text();
        throw new Error(`Kavenegar API error (HTTP ${response.status}): ${text}`);
      }

      const data = await response.json() as any;
      if (data?.return?.status !== 200) {
        throw new Error(`Kavenegar returned failure status: ${data?.return?.status} ${data?.return?.message}`);
      }

      return {
        success: true,
        messageId: String(data?.entries?.[0]?.messageid || 'kavenegar_ok'),
      };
    }

    throw new Error(`Unsupported SMS provider: "${provider}". Supported providers: "kavenegar", or "dev-outbox" in test/dev.`);
  }
}

let devOutboxSingleton: DevOutboxSmsSender | null = null;

/**
 * Pluggable SMS Sender Factory.
 * Selects DevOutboxSmsSender in test/dev environment, or ProductionSmsSender in production.
 */
export function getSmsSender(options?: { forceDevMode?: boolean; outboxPath?: string }): SmsSender {
  const isExplicitDev = options?.forceDevMode === true;
  const isEnvDev =
    process.env.SMS_DEV_MODE === 'true' ||
    process.env.NODE_ENV === 'test' ||
    process.env.SMS_PROVIDER === 'dev-outbox';

  if (isExplicitDev || isEnvDev) {
    const targetPath = options?.outboxPath || process.env.SMS_OUTBOX_PATH;
    if (!devOutboxSingleton || (targetPath && devOutboxSingleton.getOutboxFilePath() !== targetPath)) {
      devOutboxSingleton = new DevOutboxSmsSender(targetPath);
    }
    return devOutboxSingleton;
  }

  return new ProductionSmsSender();
}

/**
 * Access helper for tests to inspect the dev outbox directly.
 */
export function getDevOutbox(customPath?: string): DevOutboxSmsSender {
  if (!devOutboxSingleton || customPath) {
    devOutboxSingleton = new DevOutboxSmsSender(customPath);
  }
  return devOutboxSingleton;
}
