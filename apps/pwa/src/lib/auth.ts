import { store } from './store';
import { UserDbRecord, SessionDbRecord } from '@instasite/shared';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export function getCorsHeaders(request?: Request): Record<string, string> {
  const origin = request?.headers?.get('origin');
  if (origin) {
    return {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Credentials': 'true',
    };
  }
  return corsHeaders;
}

export interface AuthContext {
  user: UserDbRecord;
  session: SessionDbRecord;
}

/**
 * Extracts and validates the session token from the Authorization header (Bearer <token>)
 * or cookie ('session_token'). Returns the authenticated user and session, or null if unauthenticated.
 */
export function getAuthSession(request: Request): AuthContext | null {
  let token: string | null = null;

  // 1. Check Authorization header
  const authHeader = request.headers.get('authorization') || request.headers.get('Authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7).trim();
  }

  // 2. Check Cookie header if no Bearer token
  if (!token) {
    const cookieHeader = request.headers.get('cookie') || '';
    const match = cookieHeader.match(/(?:^|;\s*)session_token=([^;]+)/);
    if (match && match[1]) {
      token = decodeURIComponent(match[1]).trim();
    }
  }

  if (!token) return null;

  return store.validateSession(token);
}
