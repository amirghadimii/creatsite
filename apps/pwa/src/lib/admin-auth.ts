import { normalizeIranianMobile, UserDbRecord, SessionDbRecord } from '@instasite/shared';
import { getAuthSession } from './auth';

let hasLoggedAdminClosed = false;

/**
 * Resets the single-log state for testing purposes.
 */
export function _resetAdminLoggedState(): void {
  hasLoggedAdminClosed = false;
}

/**
 * Parses and returns the set of normalized Iranian mobile numbers from ADMIN_PHONES.
 * If ADMIN_PHONES is unset, empty, or contains no valid numbers, logs once and returns an empty set.
 */
export function getAdminAllowlist(): Set<string> {
  const envVal = process.env.ADMIN_PHONES;
  if (!envVal || !envVal.trim()) {
    if (!hasLoggedAdminClosed) {
      console.warn('[admin-auth] ADMIN_PHONES is unset or empty: admin access is fully closed (403 for all).');
      hasLoggedAdminClosed = true;
    }
    return new Set<string>();
  }

  const rawList = envVal.split(',');
  const normalizedSet = new Set<string>();

  for (const item of rawList) {
    const normalized = normalizeIranianMobile(item.trim());
    if (normalized) {
      normalizedSet.add(normalized);
    }
  }

  if (normalizedSet.size === 0) {
    if (!hasLoggedAdminClosed) {
      console.warn('[admin-auth] ADMIN_PHONES contains no valid Iranian mobile numbers: admin access is fully closed (403 for all).');
      hasLoggedAdminClosed = true;
    }
  }

  return normalizedSet;
}

// Log check once on module load
getAdminAllowlist();

/**
 * Checks whether a given phone number belongs to an allowed admin.
 */
export function isUserAdmin(phone: string | null | undefined): boolean {
  if (!phone) return false;
  const normalized = normalizeIranianMobile(phone);
  if (!normalized) return false;
  const allowlist = getAdminAllowlist();
  return allowlist.has(normalized);
}

export interface AdminAuthResult {
  authorized: boolean;
  user?: UserDbRecord;
  session?: SessionDbRecord;
  status?: 401 | 403;
  error?: string;
}

/**
 * Verifies whether the incoming HTTP Request has an active session
 * and whether the authenticated user's phone is in the ADMIN_PHONES allowlist.
 */
export function verifyAdminSession(request: Request): AdminAuthResult {
  const auth = getAuthSession(request);
  if (!auth) {
    return {
      authorized: false,
      status: 401,
      error: 'احراز هویت الزامی است. لطفاً ابتدا وارد حساب کاربری خود شوید.',
    };
  }

  if (!isUserAdmin(auth.user.phone)) {
    return {
      authorized: false,
      user: auth.user,
      session: auth.session,
      status: 403,
      error: 'دسترسی غیرمجاز. شماره همراه شما در لیست مدیران سیستم مجاز نیست.',
    };
  }

  return {
    authorized: true,
    user: auth.user,
    session: auth.session,
  };
}
