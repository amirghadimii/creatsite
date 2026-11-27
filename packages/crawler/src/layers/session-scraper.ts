import { CrawlerError } from '../errors.js';
import { fetchProfileHtml, sanitizeHandle } from './fast-probe.js';

export type ScrapedPostType = 'image' | 'carousel' | 'reel';

export interface ScrapedPost {
  id: string;
  shortcode: string;
  type: ScrapedPostType;
  caption: string;
  imageUrl?: string;
  imageBuffer?: Buffer;
  localPath?: string;
  publicUrl?: string;
  sizeBytes?: number;
  timestamp?: string;
  isVideo: boolean;
  videoUrl?: string;
  likesCount?: number;
  commentsCount?: number;
}

export interface ScrapedHighlight {
  id: string;
  title: string;
  coverUrl?: string;
}

export interface SessionScraperResult {
  posts: ScrapedPost[];
  highlights: ScrapedHighlight[];
  limitReason?: string;
}

interface RawPolarisTimelineNode {
  __typename?: string;
  pk?: string | number;
  id?: string;
  code?: string;
  media_type?: number;
  product_type?: string;
  display_uri?: string;
  display_url?: string;
  image_versions2?: { candidates?: Array<{ url?: string; width?: number; height?: number }> };
  caption?: { text?: string | null } | string | null;
  taken_at?: number | null;
  like_count?: number | null;
  comment_count?: number | null;
  edge_liked_by?: { count?: number };
  edge_media_to_comment?: { count?: number };
}

interface RawTimelineConnection {
  edges?: Array<{ node?: RawPolarisTimelineNode } & RawPolarisTimelineNode>;
  page_info?: { has_next_page?: boolean; end_cursor?: string | null };
}

interface RawHighlightNode {
  id?: string;
  title?: string;
  cover_media_cropped_thumbnail_url?: string;
}

function findNestedProperty<T>(node: unknown, key: string, predicate?: (val: unknown) => boolean): T | null {
  if (!node || typeof node !== 'object') {
    return null;
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findNestedProperty<T>(item, key, predicate);
      if (found) return found;
    }
    return null;
  }
  const record = node as Record<string, unknown>;
  if (key in record && record[key] && (!predicate || predicate(record[key]))) {
    return record[key] as T;
  }
  for (const value of Object.values(record)) {
    const found = findNestedProperty<T>(value, key, predicate);
    if (found) return found;
  }
  return null;
}

function resolvePostType(node: RawPolarisTimelineNode): ScrapedPostType {
  if (
    node.__typename === 'XIGPolarisCarouselMedia' ||
    node.media_type === 8 ||
    node.product_type === 'carousel_container'
  ) {
    return 'carousel';
  }
  if (
    node.__typename === 'XIGPolarisVideoMedia' ||
    node.media_type === 2 ||
    node.product_type === 'clips'
  ) {
    return 'reel';
  }
  return 'image';
}

function resolveBestImageUrl(node: RawPolarisTimelineNode): string | undefined {
  const candidates = node.image_versions2?.candidates;
  if (Array.isArray(candidates) && candidates.length > 0) {
    const sorted = [...candidates]
      .filter((c) => typeof c.url === 'string' && c.url.length > 0)
      .sort((a, b) => (b.width || 0) * (b.height || 0) - (a.width || 0) * (a.height || 0));
    if (sorted[0]?.url) {
      return sorted[0].url;
    }
  }
  return node.display_url || node.display_uri || undefined;
}

export class SessionScraperLayer {
  /**
   * Extracts up to 12 recent posts and any exposed highlights from Instagram's
   * public profile HTML (`polaris_ordered_timeline_connection` & `lox_highlights_connection`).
   * Never returns mock posts or highlights.
   */
  async scrape(handle: string, prefetchedHtml?: string): Promise<SessionScraperResult> {
    const cleanHandle = sanitizeHandle(handle);
    if (!cleanHandle) {
      throw new CrawlerError('HANDLE_NOT_FOUND', handle, 'Invalid or empty Instagram handle.');
    }

    const html = prefetchedHtml ?? (await fetchProfileHtml(cleanHandle)).html;

    const scriptRegex = /<script\s+type="application\/json"[^>]*>([\s\S]*?)<\/script>/gi;
    let match: RegExpExecArray | null;

    let timeline: RawTimelineConnection | null = null;
    let profileUser: { is_private?: boolean; all_media_count?: number | null } | null = null;
    const highlights: ScrapedHighlight[] = [];

    while ((match = scriptRegex.exec(html)) !== null) {
      const rawJson = match[1];
      const hasTimeline = rawJson.includes('polaris_ordered_timeline_connection');
      const hasUser = rawJson.includes('xig_user_by_username');
      if (!hasTimeline && !hasUser) {
        continue;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(rawJson);
      } catch (err) {
        if (hasTimeline) {
          throw new CrawlerError(
            'PARSE_ERROR',
            cleanHandle,
            `Failed to parse embedded timeline JSON for @${cleanHandle}.`,
            err
          );
        }
        continue;
      }

      if (hasTimeline && !timeline) {
        timeline = findNestedProperty<RawTimelineConnection>(
          parsed,
          'polaris_ordered_timeline_connection',
          (v) => Boolean(v && typeof v === 'object' && Array.isArray((v as RawTimelineConnection).edges))
        );
      }

      if (hasUser && !profileUser) {
        const user = findNestedProperty<{ username?: string; is_private?: boolean; all_media_count?: number | null }>(
          parsed,
          'xig_user_by_username',
          (v) => Boolean(v && typeof v === 'object' && ('is_private' in (v as object) || 'all_media_count' in (v as object)))
        );
        if (user) {
          profileUser = user;
        }
      }

      if (rawJson.includes('lox_highlights_connection') && highlights.length === 0) {
        const hlConn = findNestedProperty<{ edges?: Array<{ node?: RawHighlightNode } & RawHighlightNode> }>(
          parsed,
          'lox_highlights_connection',
          (v) => Boolean(v && typeof v === 'object' && Array.isArray((v as { edges?: unknown }).edges))
        );
        if (hlConn?.edges) {
          for (const edge of hlConn.edges) {
            const node = edge.node || edge;
            if (node.id && node.title) {
              highlights.push({
                id: String(node.id),
                title: String(node.title),
                coverUrl: node.cover_media_cropped_thumbnail_url || undefined,
              });
            }
          }
        }
      }
    }

    if (profileUser?.is_private) {
      throw new CrawlerError('PRIVATE_ACCOUNT', cleanHandle, `Instagram account @${cleanHandle} is private.`);
    }

    if (!timeline || !Array.isArray(timeline.edges)) {
      if (profileUser?.all_media_count === 0) {
        return {
          posts: [],
          highlights,
          limitReason: 'Account has 0 posts.',
        };
      }
      if (html.includes('LoginAndSignupPage') || html.includes('/accounts/login/')) {
        throw new CrawlerError('RATE_LIMITED', cleanHandle, `Instagram presented a login wall for @${cleanHandle}.`);
      }
      throw new CrawlerError(
        'PARSE_ERROR',
        cleanHandle,
        `Could not locate polaris_ordered_timeline_connection in Instagram HTML for @${cleanHandle}.`
      );
    }

    const posts: ScrapedPost[] = [];
    for (const edge of timeline.edges.slice(0, 12)) {
      const node = edge.node || edge;
      const shortcode = typeof node.code === 'string' ? node.code : '';
      const id = String(node.pk || node.id || shortcode);
      if (!id && !shortcode) {
        continue;
      }

      const type = resolvePostType(node);
      const captionText =
        typeof node.caption === 'string'
          ? node.caption
          : typeof node.caption?.text === 'string'
            ? node.caption.text
            : '';

      const timestamp =
        typeof node.taken_at === 'number' && Number.isFinite(node.taken_at)
          ? new Date(node.taken_at * 1000).toISOString()
          : undefined;

      const likesCount =
        typeof node.like_count === 'number'
          ? node.like_count
          : typeof node.edge_liked_by?.count === 'number'
            ? node.edge_liked_by.count
            : undefined;

      const commentsCount =
        typeof node.comment_count === 'number'
          ? node.comment_count
          : typeof node.edge_media_to_comment?.count === 'number'
            ? node.edge_media_to_comment.count
            : undefined;

      posts.push({
        id,
        shortcode: shortcode || id,
        type,
        caption: captionText,
        imageUrl: resolveBestImageUrl(node),
        timestamp,
        isVideo: type === 'reel',
        likesCount,
        commentsCount,
      });
    }

    let limitReason: string | undefined;
    if (posts.length === 0) {
      limitReason =
        profileUser?.all_media_count === 0
          ? 'Account has 0 posts.'
          : 'Unauthenticated profile HTML exposed 0 timeline posts.';
    } else if (posts.length < 12) {
      limitReason = `Unauthenticated profile HTML exposed ${posts.length} posts.`;
    } else if (timeline.page_info?.has_next_page) {
      limitReason = 'Unauthenticated profile HTML exposes up to 12 most recent posts; further pagination requires an authenticated session.';
    }

    return {
      posts,
      highlights,
      limitReason,
    };
  }
}
