/**
 * crawler-types.ts
 *
 * Minimal local type definition for SiteConfigWithMeta as produced by
 * packages/crawler/src/crawl-to-config.ts.
 *
 * This avoids adding @instasite/crawler as a dependency of @instasite/ai-engine
 * (which would create a circular dependency since crawler may import ai-engine).
 * The shape here mirrors the authoritative definition in crawler's crawl-to-config.ts.
 */

import type { SiteProjectConfig } from '@instasite/shared';

export interface SiteConfigWithMeta {
  /** The canonical config ready for the AI engine or direct rendering. */
  config: SiteProjectConfig;
  /** Provenance: source Instagram handle. */
  sourceHandle: string;
  /** Provenance: ISO timestamp of the crawl fetch. */
  fetchedAt: string;
  /** Always false — this is real crawl output, never sample/demo data. */
  isDemo: false;
  /** Short summary for quick inspection without parsing the full config. */
  summary: {
    name: string;
    biography: string;
    serviceCount: number;
    galleryCount: number;
    phonesFound: number;
    hasWhatsapp: boolean;
    externalUrl: string | null;
    highlightCount: number;
    postCount: number;
  };
}
