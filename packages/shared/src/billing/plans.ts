import fs from 'node:fs';
import path from 'node:path';
import { PlanDefinition, PlanLimits } from '../types.js';

export interface BasePlanTemplate {
  id: string;
  name: string;
  description: string;
  features: string[];
  limits: PlanLimits;
}

/**
 * Standard base plan definitions without hardcoded prices.
 * Per Task 5.3 specifications: Prices come ONLY from config (e.g. PLANS_CONFIG / plans-config.json).
 * If no price is configured, the plan is NOT purchasable and the system states so plainly.
 */
export const BASE_PLANS: Record<string, BasePlanTemplate> = {
  starter: {
    id: 'starter',
    name: 'پلن پایه (Starter)',
    description: 'راه‌اندازی سریع وب‌سایت PWA روی زیردامنه اختصاصی pwacreat.ir',
    features: [
      'ساب‌دامین رایگان pwacreat.ir',
      'طراحی PWA استاندارد و هماهنگ با موبایل',
      'اتصال مستقیم به محتوای اینستاگرام',
      'پشتیبانی از قالب‌های پایه',
    ],
    limits: {
      customDomainAllowed: false,
      maxSites: 1,
      badgeRemoval: false,
      prioritySupport: false,
      customDesign: false,
    },
  },
  pro: {
    id: 'pro',
    name: 'پلن حرفه‌ای (Pro)',
    description: 'اتصال دامنه اختصاصی، حذف نشان و بهینه‌سازی فنی سئو برای رشد کسب‌وکار',
    features: [
      'اتصال دامنه اختصاصی (ir. یا com.)',
      'حذف نشان تبلیغاتی اینستاسایت',
      'صدور گواهی امنیتی SSL رایگان',
      'بهینه‌سازی فنی سئو و متاتگ‌های Schema.org',
      'ثبت فرم‌های مشاوره و لید اختصاصی',
    ],
    limits: {
      customDomainAllowed: true,
      maxSites: 1,
      badgeRemoval: true,
      prioritySupport: true,
      customDesign: false,
    },
  },
  business: {
    id: 'business',
    name: 'پلن تجاری (Business)',
    description: 'امکانات سازمانی، پشتیبانی چندسایته، طراحی پیشرفته با هوش مصنوعی و اولویت بالا',
    features: [
      'اتصال دامنه اختصاصی برای تمامی سایت‌ها',
      'مدیریت تا ۵ وب‌سایت در یک حساب کاربری',
      'حذف کامل تمام نشان‌های تجاری پلتفرم',
      'تولید طرح و چیدمان اختصاصی با هوش مصنوعی',
      'پشتیبانی اختصاصی و اولویت‌دار',
    ],
    limits: {
      customDomainAllowed: true,
      maxSites: 5,
      badgeRemoval: true,
      prioritySupport: true,
      customDesign: true,
    },
  },
};

/**
 * Parses raw pricing configuration from environment variable or optional config file.
 * Format can be:
 * - JSON string in PLANS_CONFIG env: `{"pro": 490000, "business": 1200000}`
 * - JSON string with objects: `{"pro": {"priceToman": 490000}}`
 * - Path to a JSON file in PLANS_CONFIG or PLANS_CONFIG_PATH
 */
export function loadRawPlansConfig(
  explicitConfig?: Record<string, number | { priceToman: number | null }>
): Record<string, number | null> {
  if (explicitConfig) {
    const normalized: Record<string, number | null> = {};
    for (const [key, val] of Object.entries(explicitConfig)) {
      if (typeof val === 'number') {
        normalized[key] = val;
      } else if (val && typeof val.priceToman === 'number') {
        normalized[key] = val.priceToman;
      } else {
        normalized[key] = null;
      }
    }
    return normalized;
  }

  const envConfigStr = process.env.PLANS_CONFIG?.trim();
  const envConfigPath = process.env.PLANS_CONFIG_PATH?.trim();

  let rawJson: string | null = null;

  // 1. Check if PLANS_CONFIG is a direct file path
  if (envConfigStr && (envConfigStr.endsWith('.json') || fs.existsSync(envConfigStr))) {
    try {
      if (fs.existsSync(envConfigStr)) {
        rawJson = fs.readFileSync(envConfigStr, 'utf-8');
      }
    } catch {
      // ignore
    }
  }

  // 2. Check if PLANS_CONFIG_PATH is provided
  if (!rawJson && envConfigPath) {
    try {
      if (fs.existsSync(envConfigPath)) {
        rawJson = fs.readFileSync(envConfigPath, 'utf-8');
      }
    } catch {
      // ignore
    }
  }

  // 3. Fallback: check storage/plans-config.json if it exists
  if (!rawJson && !envConfigStr) {
    const defaultStoragePath = path.join(process.cwd(), 'storage', 'plans-config.json');
    if (fs.existsSync(defaultStoragePath)) {
      try {
        rawJson = fs.readFileSync(defaultStoragePath, 'utf-8');
      } catch {
        // ignore
      }
    }
  }

  // 4. Check if PLANS_CONFIG is inline JSON string
  if (!rawJson && envConfigStr && (envConfigStr.startsWith('{') || envConfigStr.startsWith('['))) {
    rawJson = envConfigStr;
  }

  if (!rawJson) {
    return {};
  }

  try {
    const parsed = JSON.parse(rawJson);
    const result: Record<string, number | null> = {};

    if (parsed && typeof parsed === 'object') {
      for (const [key, val] of Object.entries(parsed)) {
        if (typeof val === 'number' && !isNaN(val)) {
          result[key] = val;
        } else if (val && typeof val === 'object' && typeof (val as any).priceToman === 'number') {
          result[key] = (val as any).priceToman;
        } else {
          result[key] = null;
        }
      }
    }
    return result;
  } catch {
    return {};
  }
}

/**
 * Returns all system plans with their configured prices in Toman.
 * If a plan has no price configured in config/env, purchasable is strictly false
 * and priceToman is null.
 */
export function getPlans(
  explicitConfig?: Record<string, number | { priceToman: number | null }>
): PlanDefinition[] {
  const prices = loadRawPlansConfig(explicitConfig);

  return Object.values(BASE_PLANS).map((base) => {
    const configuredPrice = prices[base.id];
    const isPriceConfigured = typeof configuredPrice === 'number' && configuredPrice > 0;

    return {
      id: base.id,
      name: base.name,
      description: base.description,
      features: [...base.features],
      limits: { ...base.limits },
      priceToman: isPriceConfigured ? configuredPrice : null,
      purchasable: isPriceConfigured,
      reasonNotPurchasable: isPriceConfigured
        ? undefined
        : 'قیمت این پلن در سیستم تنظیم نشده است (در انتظار تعیین قیمت توسط مدیر سیستم)',
    };
  });
}

/**
 * Retrieves a single plan by ID with its configured price.
 */
export function getPlanById(
  planId: string,
  explicitConfig?: Record<string, number | { priceToman: number | null }>
): PlanDefinition | null {
  const all = getPlans(explicitConfig);
  return all.find((p) => p.id === planId) || null;
}
