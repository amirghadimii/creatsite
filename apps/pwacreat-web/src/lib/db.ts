import Dexie, { type Table } from 'dexie';
import type { SiteData } from './canonicalData';

export class PwaCreatDatabase extends Dexie {
  sites!: Table<SiteData, string>;

  constructor() {
    super('PwaCreatWebDB');
    this.version(1).stores({
      sites: 'id, handle, domain, createdAt',
    });
  }
}

export const db = new PwaCreatDatabase();

/**
 * مقداردهی اولیه پایگاه داده محلی Dexie (بدون دیتای ساختگی یا اجبار حالت موک)
 */
export async function initializeDatabase(): Promise<void> {
  // Dexie acts strictly as an explicit offline cache and does not seed fake sample data
  return Promise.resolve();
}

/**
 * ذخیره سایت‌های واقعی دریافت شده از سرور در کش آفلاین Dexie
 */
export async function syncSitesToOfflineCache(sites: SiteData[]): Promise<void> {
  try {
    await db.sites.clear();
    if (sites.length > 0) {
      await db.sites.bulkPut(sites);
    }
  } catch (err) {
    console.warn('Failed to sync sites to Dexie offline cache:', err);
  }
}
