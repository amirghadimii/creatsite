import { CrawlerError } from '../errors.js';

export interface FastProbeResult {
  handle: string;
  fullName: string;
  biography: string;
  profilePicUrl?: string;
  profilePicBuffer?: Buffer;
  category?: string;
  followerCount?: number;
  followingCount?: number;
  postCount?: number;
  isPrivate: boolean;
  isVerified: boolean;
  externalUrl?: string;
}

const BROWSER_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
};

interface RawXigUser {
  username?: string;
  full_name?: string;
  biography?: string;
  profile_pic_url?: string;
  profile_pic_url_hd?: string;
  is_private?: boolean;
  is_verified?: boolean;
  follower_count?: number | null;
  following_count?: number | null;
  all_media_count?: number | null;
  category_name?: string | null;
  business_category_name?: string | null;
  category?: string | null;
  external_url?: string | null;
  bio_links?: Array<{ url?: string | null }>;
}

/**
 * Recursively searches a parsed Relay JSON payload for `xig_user_by_username`
 * containing profile metadata (skipping timeline-only stubs).
 */
function findXigUser(node: unknown): RawXigUser | null {
  if (!node || typeof node !== 'object') {
    return null;
  }

  const record = node as Record<string, unknown>;
  const candidate = record.xig_user_by_username;
  if (candidate && typeof candidate === 'object') {
    const user = candidate as RawXigUser;
    if (typeof user.username === 'string' || typeof user.is_private === 'boolean') {
      return user;
    }
  }

  const values = Array.isArray(node) ? node : Object.values(record);
  for (const value of values) {
    const found = findXigUser(value);
    if (found) {
      return found;
    }
  }
  return null;
}

/**
 * Parses an integer count from Instagram's `og:description` meta tag,
 * e.g. `"25 Followers, 6 Following, 14 Posts - ..."` or `"8,658 Posts"`.
 */
function parseOgCount(ogDescription: string | undefined, label: 'Followers' | 'Following' | 'Posts'): number | undefined {
  if (!ogDescription) {
    return undefined;
  }
  const match = ogDescription.match(new RegExp(`([\\d,]+(?:\\.\\d+)?[KMB]?)\\s+${label}\\b`, 'i'));
  if (!match) {
    return undefined;
  }
  const raw = match[1].replace(/,/g, '').toUpperCase();
  const multipliers: Record<string, number> = { K: 1_000, M: 1_000_000, B: 1_000_000_000 };
  const suffix = raw.slice(-1);
  if (suffix in multipliers) {
    const num = Number.parseFloat(raw.slice(0, -1));
    return Number.isFinite(num) ? Math.round(num * multipliers[suffix]) : undefined;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function sanitizeHandle(rawHandle: string): string {
  return rawHandle
    .replace(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\//i, '')
    .replace(/[@/]/g, '')
    .trim()
    .replace(/[^a-zA-Z0-9._]/g, '')
    .toLowerCase();
}

/**
 * Fetches the public Instagram profile HTML with browser-like headers and
 * normalizes HTTP / login-wall failures into typed `CrawlerError`s.
 */
export async function fetchProfileHtml(handle: string): Promise<{ cleanHandle: string; html: string }> {
  const cleanHandle = sanitizeHandle(handle);
  if (!cleanHandle) {
    throw new CrawlerError('HANDLE_NOT_FOUND', handle, 'Invalid or empty Instagram handle.');
  }

  let response: Response;
  try {
    response = await fetch(`https://www.instagram.com/${cleanHandle}/`, {
      headers: BROWSER_HEADERS,
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    throw new CrawlerError(
      'NETWORK_ERROR',
      cleanHandle,
      `Network error while fetching @${cleanHandle} from Instagram.`,
      err
    );
  }

  if (response.status === 429) {
    throw new CrawlerError('RATE_LIMITED', cleanHandle, `Instagram rate-limited requests for @${cleanHandle} (HTTP 429).`);
  }
  if (response.status === 404) {
    throw new CrawlerError('HANDLE_NOT_FOUND', cleanHandle, `Instagram handle @${cleanHandle} not found (HTTP 404).`);
  }
  if (response.status === 401 || response.status === 403) {
    throw new CrawlerError(
      'RATE_LIMITED',
      cleanHandle,
      `Instagram blocked unauthenticated access for @${cleanHandle} (HTTP ${response.status}).`
    );
  }
  if (!response.ok) {
    throw new CrawlerError(
      'NETWORK_ERROR',
      cleanHandle,
      `Unexpected HTTP ${response.status} from Instagram for @${cleanHandle}.`
    );
  }

  if (response.url.includes('/accounts/login') || response.url.includes('/challenge/')) {
    throw new CrawlerError(
      'RATE_LIMITED',
      cleanHandle,
      `Instagram redirected @${cleanHandle} to a login or challenge wall.`
    );
  }

  let html: string;
  try {
    html = await response.text();
  } catch (err) {
    throw new CrawlerError('NETWORK_ERROR', cleanHandle, `Failed to read Instagram response body for @${cleanHandle}.`, err);
  }

  return { cleanHandle, html };
}

export class FastProbeLayer {
  /**
   * Fetches public profile metadata from Instagram's public profile HTML
   * (embedded RelayPrefetchedStreamCache `xig_user_by_username` + OpenGraph tags).
   * Throws a typed `CrawlerError` on failure; never returns synthetic fallback data.
   */
  async probe(handle: string): Promise<FastProbeResult> {
    const { result } = await this.probeWithHtml(handle);
    return result;
  }

  /**
   * Same as `probe(handle)`, also returning the fetched HTML so downstream
   * layers can extract timeline posts without issuing a duplicate request.
   */
  async probeWithHtml(handle: string): Promise<{ result: FastProbeResult; html: string }> {
    const { cleanHandle, html } = await fetchProfileHtml(handle);

    const user = this.extractUserFromHtml(html, cleanHandle);

    if (user.is_private) {
      throw new CrawlerError('PRIVATE_ACCOUNT', cleanHandle, `Instagram account @${cleanHandle} is private.`);
    }

    const ogDesc = html.match(/property="og:description"\s+content="([^"]*)"/i)?.[1];
    const profilePicUrl = user.profile_pic_url_hd || user.profile_pic_url || undefined;
    const profilePicBuffer = profilePicUrl ? await this.downloadProfilePic(profilePicUrl) : undefined;
    const category = user.category_name || user.business_category_name || user.category || undefined;
    const externalUrl = user.external_url || user.bio_links?.[0]?.url || undefined;

    return {
      html,
      result: {
        handle: user.username || cleanHandle,
        fullName: user.full_name || user.username || cleanHandle,
        biography: typeof user.biography === 'string' ? user.biography : '',
        profilePicUrl,
        profilePicBuffer,
        category: category || undefined,
        followerCount: typeof user.follower_count === 'number' ? user.follower_count : parseOgCount(ogDesc, 'Followers'),
        followingCount: typeof user.following_count === 'number' ? user.following_count : parseOgCount(ogDesc, 'Following'),
        postCount: typeof user.all_media_count === 'number' ? user.all_media_count : parseOgCount(ogDesc, 'Posts'),
        isPrivate: Boolean(user.is_private),
        isVerified: Boolean(user.is_verified),
        externalUrl: externalUrl || undefined,
      },
    };
  }

  private extractUserFromHtml(html: string, cleanHandle: string): RawXigUser {
    const scriptRegex = /<script\s+type="application\/json"[^>]*>([\s\S]*?)<\/script>/gi;
    let match: RegExpExecArray | null;

    while ((match = scriptRegex.exec(html)) !== null) {
      const rawJson = match[1];
      if (!rawJson.includes('xig_user_by_username')) {
        continue;
      }
      try {
        const parsed = JSON.parse(rawJson);
        const user = findXigUser(parsed);
        if (user) {
          return user;
        }
      } catch (err) {
        throw new CrawlerError('PARSE_ERROR', cleanHandle, `Failed to parse embedded profile JSON for @${cleanHandle}.`, err);
      }
    }

    if (
      html.includes('PolarisError') ||
      html.includes("Sorry, this page isn't available") ||
      html.includes('Page not found') ||
      (/<title[^>]*>\s*Instagram\s*<\/title>/i.test(html) && !html.includes('property="og:title"'))
    ) {
      throw new CrawlerError('HANDLE_NOT_FOUND', cleanHandle, `Instagram handle @${cleanHandle} does not exist.`);
    }

    if (html.includes('LoginAndSignupPage') || html.includes('/accounts/login/')) {
      throw new CrawlerError('RATE_LIMITED', cleanHandle, `Instagram presented a login wall for @${cleanHandle}.`);
    }

    throw new CrawlerError('PARSE_ERROR', cleanHandle, `Could not locate profile metadata in Instagram HTML for @${cleanHandle}.`);
  }

  private async downloadProfilePic(url: string): Promise<Buffer | undefined> {
    try {
      const picRes = await fetch(url, { signal: AbortSignal.timeout(5_000) });
      if (picRes.ok) {
        return Buffer.from(await picRes.arrayBuffer());
      }
    } catch {
      // Best-effort avatar download; MediaOptimizer can fall back to a local logo placeholder
    }
    return undefined;
  }
}
