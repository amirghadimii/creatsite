# Instasite Monorepo Audit (Task 1.1)

> **Scope:** Read-only audit of `apps/pwa`, `apps/renderer`, `workers/gemini-proxy`, `packages/crawler`, `packages/ai-engine`, `packages/site-templates`, `packages/design-system`, `packages/shared`, `SPEC.md`, `DEPLOYMENT.md`, Docker files, and gap analysis against `apps/pwacreat-web`.

---

## 1. Inventory

| Workspace / File | Purpose | Stack | Status | Evidence (Key Files) |
|---|---|---|---|---|
| `apps/pwa` (`@instasite/pwa`) | Main SaaS Studio, crawl trigger, AI edit UI, lead/booking APIs | Next.js 15.1.7, React 19, Tailwind CSS 3.4 | **Partial** | `apps/pwa/src/app/api/crawl/route.ts`, `apps/pwa/src/lib/store.ts`, `apps/pwa/src/app/studio/[projectId]/page.tsx` (uses in-memory `ProjectStore`, hardcodes `isMockMode: true` for AI, no static serving for `/storage/sites/...`) |
| `apps/renderer` (`@instasite/renderer`) | Multi-tenant subdomain renderer (`*.appwebino.ir`) | Next.js 15.1.7, React 19, Tailwind CSS 3.4 | **Skeleton** | `apps/renderer/src/middleware.ts`, `apps/renderer/src/app/page.tsx`, `apps/renderer/src/app/sitemap.ts` (middleware extracts `x-instasite-subdomain`, but `page.tsx` ignores it and always renders hardcoded `fallbackConfig` for `doctor.jabbari`) |
| `apps/pwacreat-web` (`pwacreat-web`) | Standalone client-side PWA frontend (inspected read-only) | Vite, React, Tailwind CSS, Dexie (IndexedDB) | **Complete (Client-Side)** | `apps/pwacreat-web/src/App.tsx`, `apps/pwacreat-web/src/lib/db.ts`, `apps/pwacreat-web/src/lib/canonicalData.ts` |
| `workers/gemini-proxy` (`@instasite/gemini-proxy`) | Cloudflare Worker proxy for Gemini 3.8 Flash | TypeScript, Cloudflare Workers (`wrangler` 3.111) | **Complete** | `workers/gemini-proxy/src/index.ts`, `workers/gemini-proxy/wrangler.toml` (implements `X-Internal-Secret` check, `thinkingLevel` mapping, JSON output) |
| `packages/crawler` (`@instasite/crawler`) | 4-layer Instagram crawler + WebP media optimizer | TypeScript, `sharp`, `node:child_process` | **Partial (Mostly Mocked)** | `packages/crawler/src/pipeline.ts`, `layers/fast-probe.ts`, `layers/session-scraper.ts`, `layers/reel-extractor.ts`, `layers/media-optimizer.ts` (`MediaOptimizer` works; `SessionScraperLayer` & `ReelExtractorLayer` are mocked; `FastProbeLayer` falls back to synthetic data) |
| `packages/ai-engine` (`@instasite/ai-engine`) | Gemini proxy client, Persian prompts, vertical presets | TypeScript, Zod | **Complete (Mock Fallback)** | `packages/ai-engine/src/client.ts`, `prompts.ts`, `template-catalog.ts` (real proxy client exists, but defaults to mock mode if env vars absent and is forced to `isMockMode: true` in `apps/pwa`) |
| `packages/site-templates` (`@instasite/site-templates`) | `SiteRenderer`, 4 templates, 10 section components, Playwright responsive audit | React 19, Tailwind CSS, Playwright | **Complete** | `packages/site-templates/src/SiteRenderer.tsx`, `templates/*.tsx`, `sections/*.tsx`, `responsive-audit.ts` |
| `packages/design-system` (`@instasite/design-system`) | 6 preset color palettes & WCAG 2.1 contrast helpers | TypeScript | **Complete** | `packages/design-system/src/palettes.ts` |
| `packages/shared` (`@instasite/shared`) | Shared types, Zod schemas, Drizzle SQLite schema, Persian bio/number parser | TypeScript, Zod, Drizzle ORM (`sqlite-core`) | **Complete (DB Schema Unwired)** | `packages/shared/src/types.ts`, `packages/shared/src/db/schema.ts`, `packages/shared/src/persian-parser.ts` (SQLite schema defined, no DB driver/client wired) |
| Root Infra & Docs | Specs, Nginx/DNS deployment guide, Docker setup, audit scripts | Markdown, Docker, Docker Compose, TypeScript | **Partial** | `SPEC.md`, `DEPLOYMENT.md`, `Dockerfile`, `docker-compose.yml`, `package.json` (note: root `package.json` defines `"dev:api": "pnpm --filter @instasite/api dev"`, but `@instasite/api` does not exist) |

---

## 2. APIs & Contracts

### `packages/crawler` (`@instasite/crawler`)
* **`InstagramCrawlPipeline`** (`packages/crawler/src/pipeline.ts`)
  * `constructor(storageBaseDir?: string)`
  * `run(options: CrawlPipelineOptions): Promise<PipelineExecutionResult>`
    * **Inputs:** `{ handle: string; tier?: 'fast' | 'custom'; vertical?: BusinessVertical; onProgress?: (event: PipelineProgressEvent) => void; storageBaseDir?: string; cachedConfig?: SiteProjectConfig | null }`
    * **Outputs:** `{ handle, probe: FastProbeResult, scraper: SessionScraperResult, assets: { logo, hero, cards, gallery }, cleanedBio, phones, addresses, whatsapp }`
* **`FastProbeLayer`** (`packages/crawler/src/layers/fast-probe.ts`)
  * `probe(handle: string): Promise<FastProbeResult>` -> `{ handle, fullName, biography, profilePicUrl?, profilePicBuffer?, isPrivate, externalUrl? }`
* **`SessionScraperLayer`** (`packages/crawler/src/layers/session-scraper.ts`)
  * `scrape(handle: string): Promise<SessionScraperResult>` -> `{ posts: ScrapedPost[], highlights: ScrapedHighlight[] }`
* **`ReelExtractorLayer`** (`packages/crawler/src/layers/reel-extractor.ts`)
  * `calculateLaplacianVariance(grayscalePixels: Uint8Array, width: number, height: number): number`
  * `extractSharpFrames(videoUrlOrPath: string, maxFrames = 3): Promise<ExtractedFrame[]>`
* **`MediaOptimizer`** (`packages/crawler/src/layers/media-optimizer.ts`)
  * `constructor(baseStorageDir?: string)`
  * `getAssetsDir(handle: string): string`
  * `ensureStorageDir(handle: string): Promise<string>`
  * `optimizeLogo(handle: string, inputBufferOrPath: Buffer | string): Promise<OptimizedAsset>`
  * `optimizeHero(handle: string, inputBufferOrPath: Buffer | string): Promise<OptimizedAsset>`
  * `optimizeCard(handle: string, inputBufferOrPath: Buffer | string, customName: string): Promise<OptimizedAsset>`
  * `generatePlaceholderAsset(handle: string, type: 'logo' | 'hero' | 'card', customName?: string, label?: string): Promise<OptimizedAsset>`
* **`buildReferenceBoards`** (`packages/crawler/src/reference-crawler.ts`)
  * `buildReferenceBoards(baseDir?: string): Promise<void>` — writes `manifest.json` and `board.webp` for all 8 verticals.

### `packages/ai-engine` (`@instasite/ai-engine`)
* **`InstasiteAiClient`** (`packages/ai-engine/src/client.ts`)
  * `constructor(config?: { workerEndpoint?: string; internalSecret?: string; isMockMode?: boolean })`
  * `generateFastSite(params): Promise<SiteProjectConfig>` — `action: 'fast'` (`thinkingLevel: 'LOW'`). Inputs: `{ projectId, handle, vertical, bioText, captions?, detectedName?, detectedPhones?, detectedAddresses?, detectedWhatsapp?, localLogo?, localHero?, localGallery? }`.
  * `generateCustomSite(params): Promise<SiteProjectConfig>` — `action: 'custom'` (`thinkingLevel: 'HIGH'`). Inputs: `{ projectId, handle, vertical, bioText, brandIdentityNotes?, localLogo?, localHero?, localGallery? }`.
  * `editStyle(currentConfig: SiteProjectConfig, instruction: string): Promise<SiteProjectConfig>` — `action: 'edit-style'` (`thinkingLevel: 'LOW'`).
  * `editStructure(currentConfig: SiteProjectConfig, instruction: string): Promise<SiteProjectConfig>` — `action: 'edit-structure'` (`thinkingLevel: 'MEDIUM'`).
* **Prompt & Catalog Helpers** (`prompts.ts`, `template-catalog.ts`)
  * `buildFastGenerationPrompt(params): string`, `buildCustomGenerationPrompt(params): string`, `buildEditStylePrompt(params): string`, `buildEditStructurePrompt(params): string`
  * `getVerticalPreset(vertical?: string): VerticalPreset`

### `workers/gemini-proxy`
* **`POST /`** (`workers/gemini-proxy/src/index.ts`)
  * **Headers:** `Content-Type: application/json`, `X-Internal-Secret` (validated if `env.INTERNAL_SECRET` is set)
  * **Input:** `{ action: 'fast' | 'custom' | 'edit-style' | 'edit-structure', prompt: string, systemInstruction?: string, currentConfig?: any, responseSchema?: any, imagePart?: { mimeType: string; data: string } }`
  * **Output:** `{ success: true, action, thinkingLevel, data, usageMetadata }` (or `{ error, status?, details? }`)

### `apps/pwa` HTTP Endpoints
* `POST /api/crawl`: `{ handle, tier?, vertical? }` -> runs `InstagramCrawlPipeline` + `InstasiteAiClient` (mock mode) -> returns `{ success: true, projectId, config }`.
* `GET /api/projects/[id]`: returns `SiteProjectConfig` or `404`.
* `PUT /api/projects/[id]`: saves updated `SiteProjectConfig` to in-memory store -> `{ success: true, config }`.
* `POST /api/ai/edit`: `{ projectId, instruction, type }` -> checks 3-credit limit (logs `quota_exceeded` lead on `403`), calls `InstasiteAiClient` (mock mode) -> `{ success: true, config, remainingCredits }`.
* `POST /api/leads` / `GET /api/leads?temperature=warm|hot`: creates or lists `LeadDbRecord[]`.
* `POST /api/bookings` / `GET /api/bookings`: creates or lists `BookingSubmissionDbRecord[]`.

### `apps/renderer`
* **`middleware.ts`**: Reads `Host` header (`*.appwebino.ir`, `*.localhost`, or `?subdomain=` query param; defaults to `'doctorjabbari'`) and sets `x-instasite-subdomain` response header.
* **`GET /`** (`apps/renderer/src/app/page.tsx`): Server component rendering `<SiteRenderer config={fallbackConfig} />` with Schema.org `LocalBusiness` JSON-LD and OpenGraph metadata.
* **`GET /robots.txt`** (`robots.ts`) & **`GET /sitemap.xml`** (`sitemap.ts`).

---

## 3. Instagram Crawling

* **Does it fetch real Instagram data today?** Partially at best, and **not at all for posts, highlights, or reels**.
* **Method used:**
  1. `FastProbeLayer.probe(handle)` attempts an unauthenticated `fetch` to `https://www.instagram.com/${cleanHandle}/?__a=1&__d=dis` with a desktop Chrome `User-Agent` and 3-second timeout. If `graphql.user` or `data.user` is returned, it extracts `full_name`, `biography`, `is_private`, `external_url`, and downloads `profile_pic_url_hd || profile_pic_url` into a `Buffer`.
  2. If that fails (common due to Instagram login walls / rate limits / IP blocks), it runs `python -m instaloader --profile <handle> --no-pictures --no-videos` with a 4-second timeout, **but discards the output** (`// Parse stdout if needed`) and does not read any downloaded files.
  3. Final fallback returns a synthetic `fullName` (uppercased handle) and a generic Persian biography.
* **What is returned for a handle:** `PipelineExecutionResult` containing `probe`, `scraper`, `assets` (local WebP paths), `cleanedBio`, `phones`, `addresses`, and `whatsapp` extracted by `parseInstagramBio`.
* **What is mocked or missing:**
  * `SessionScraperLayer.scrape()` is **100% mocked**: returns 4 hardcoded highlights (`خدمات ما`, `نمونه‌کارها`, `رضایت مشتریان`, `آدرس و تماس`) and 3 hardcoded posts. No Crawlee, Playwright, or Instagram session/cookie logic exists.
  * `ReelExtractorLayer.extractSharpFrames()` is **100% mocked**: ignores `videoUrlOrPath` and returns synthetic `ExtractedFrame` objects without image buffers or file paths (`yt-dlp` and `ffmpeg` are installed in `Dockerfile` but never called in code).
  * `InstagramCrawlPipeline.run()` always generates SVG-based WebP placeholders via `MediaOptimizer.generatePlaceholderAsset()` for `hero.webp`, `gallery-1..3.webp`, and `service-1..3.webp` instead of downloading/optimizing real post media.

**Task 2.1 Update (Real Profile Crawl):** `FastProbeLayer.probe()` now fetches real public Instagram profile metadata (full name, biography, profile picture URL & downloaded `Buffer`, category/business type when exposed, follower/following/post counts, `isPrivate`, `isVerified`, and `externalUrl`) via unauthenticated HTML fetching of `https://www.instagram.com/<handle>/` using browser-like headers and parsing the embedded Relay JSON (`xig_user_by_username`) plus OpenGraph `og:description` meta tags. This replaced the `?__a=1` endpoint (blocked by `400 SecFetch Policy violation`) and `instaloader` 4.16 (which hits `429 Too Many Requests` on `api/v1/users/web_profile_info/` in this environment), and removed the synthetic profile fallback in favor of typed `CrawlerError` errors (`HANDLE_NOT_FOUND`, `PRIVATE_ACCOUNT`, `RATE_LIMITED`, `NETWORK_ERROR`, `PARSE_ERROR`).

**Task 2.2 Update (Real Content & Media Crawl):** `SessionScraperLayer.scrape()` and `InstagramCrawlPipeline.run()` now extract real public posts (up to 12 most recent) and any exposed highlight metadata (`lox_highlights_connection`) from the embedded Relay JSON (`polaris_ordered_timeline_connection`) in the same profile HTML response—no mock posts or SVG post placeholders. For `@appwebino`, **12 real posts** (5 carousels, 7 reels/video covers) and **1 highlight** (`نمونه کار`) were extracted; `timestamp`, `likesCount`, and `commentsCount` are omitted (`undefined`) when not exposed in `polaris_ordered_timeline_connection`, and `limitReason` records the unauthenticated 12-post pagination cap. Each post image/reel cover is downloaded and converted via `MediaOptimizer.optimizePostImage()` (Sharp → WebP) into `storage/sites/{handle}/assets/post-{shortcode}.webp`, and real post buffers are used to generate `hero.webp`, `gallery-1..3.webp`, and `service-1..3.webp`. Crawl results and asset manifests are cached in `CrawlCacheStore` (in-memory + `storage/sites/{handle}/crawl-cache.json`) using the `CrawlCacheDbRecord` (`crawl_cache`) shape with `fetchedAt` and `expiresAt`. **Remaining for later:** highlight story items/media download, full reel video download & sharp-frame extraction (`ReelExtractorLayer` / `yt-dlp` + `ffmpeg`), and wiring `CrawlCacheStore` to SQLite.

---

## 4. Site Generation & Publishing

### 4.1 Crawl → Canonical SiteProjectConfig Mapper (Task 3.1 — completed 2026-11-25)

**File:** `packages/crawler/src/crawl-to-config.ts`

**What it does:**
Maps the raw output of `InstagramCrawlPipeline` (`PipelineExecutionResult`) to the canonical `SiteProjectConfig` schema defined in `@instasite/shared`. The mapper is a pure, deterministic function — no network calls, no AI model, no invented values.

**Input:** `PipelineExecutionResult` — the struct returned by `InstagramCrawlPipeline.run()`, containing:
- `probe` (FastProbeResult): `fullName`, `biography`, `externalUrl`, `followerCount`, …
- `scraper` (SessionScraperResult): up to 12 `ScrapedPost[]` each with `localPath` / `publicUrl` (local WebP), plus `highlights[]`
- `assets`: `logo`, `hero`, `cards`, `gallery` as `OptimizedAsset` (all local WebP)
- `cleanedBio`, `phones[]`, `addresses[]`, `whatsapp` — parsed by `parseInstagramBio`

**Output:** `SiteConfigWithMeta` — wraps canonical `SiteProjectConfig` with:
- `sourceHandle` (string) — the Instagram handle crawled
- `fetchedAt` (ISO 8601) — timestamp from the crawl cache
- `isDemo: false` / `isSample: false` — always; real crawl output, sample flags OFF
- `summary` — human-readable counts (`serviceCount`, `galleryCount`, `phonesFound`, `hasWhatsapp`, `externalUrl`, `highlightCount`, `postCount`, `biography`, `about`)

**Mapping rules (invariants):**
| `SiteProjectConfig` field | Source |
|---|---|
| `business.name` | `probe.fullName` (Site Title) |
| `business.about` | `result.cleanedBio` (Cleaned biography, line breaks preserved) |
| `business.logo` | `assets.logo.publicUrl` (Must start with `/storage/`) |
| `business.heroImage` | `assets.hero.publicUrl` (Must start with `/storage/`, fallback to logo) |
| `business.services[i].image` | `post.publicUrl` (Local WebP only — posts without `localPath` are skipped) |
| `business.services[i].title` | First non-hashtag, non-empty caption line, truncated to 60 chars |
| `business.services[i].price` | `null` / omitted — **never invented** |
| `business.gallery[]` | `publicUrl` of every post with a local WebP (exact item count matches crawl, up to 12) |
| `sectionsOrder[i].label` | Mapped from matching Instagram highlights (e.g. "نمونه کار" → `gallery.label`, "خدمات" → `services.label`) |
| `business.phones[]` | `result.phones` from `parseInstagramBio` (empty array if none found) |
| `business.whatsapp` | `result.whatsapp` from `parseInstagramBio` (`null` if none found) |
| `business.addresses[]` | `result.addresses` from `parseInstagramBio` (empty array if none found) |
| `publish.customDomain` | `probe.externalUrl` (Website link) |
| `business.tagline`, `brandTone`, `design.tokens`, `business.faqs` | **Empty / null — never invented** |

**Persistence:** `saveSiteConfig()` writes `site-config.json` alongside `crawl-cache.json` in `storage/sites/{handle}/`.

**Wire-up:** Called at the end of `InstagramCrawlPipeline.run()` after `cacheStore.set()`. Result is attached as `PipelineExecutionResult.siteConfig`.

**Unit tests:** `packages/crawler/src/crawl-to-config.test.ts` — 24 tests (2 suites) using a fixed `PipelineExecutionResult` fixture, no network. Run with `node --test dist/crawl-to-config.test.js`. All 24 pass.

**AI generation (ai-engine) is NOT in this path.** `SiteProjectConfig` fields that require AI-generated content (`tagline`, `brandTone`, design tokens, `faqs`, service descriptions) are left empty strings / empty arrays. These are populated in **Task 3.2** by `InstasiteAiClient.generateFastSite()` / `generateCustomSite()`.

### 4.2 AI Enrichment, Studio Application, and Immutable Versioning (Task 3.2 — completed 2026-11-25)

**Files:**
- `packages/ai-engine/src/enricher.ts` — `enrichSiteConfig()`: AI enrichment step mapping real captions to service descriptions, grounded 3–5 FAQs, tagline, cleaned about text, and vertical tone via Gemini proxy (`action: 'enrich'`). Fails with typed `AiEnrichmentError` (`KEY_MISSING`, `API_ERROR`, `PARSE_ERROR`, `INVALID_INPUT`) if keys/proxies are absent or fail — never fabricates mock AI output or silently falls back to synthetic copy.
- `packages/ai-engine/src/studio.ts` — `applyStudioSettings()`: applies `templateId` (`classic`, `modern`, `minimal`, `custom`), `paletteId` (from `@instasite/design-system`), and section toggles; rejects invalid IDs with typed `StudioApplicationError`.
- `packages/crawler/src/version-store.ts` — `VersionStore`: manages immutable version snapshots under `storage/sites/{handle}/versions/v{n}.json` with `SiteVersionMeta` (`version`, `timestamp`, `changeSummary`, `action`), updating `site-config.json` with `currentVersion` metadata while leaving historical versions strictly untouched.
- `workers/gemini-proxy/src/index.ts` — extended with `'enrich'` action mapping to `thinkingLevel: 'MEDIUM'`.

**Real vs. Stubbed State:**
- **Real:**
  - Real prompt construction strictly grounded in profile biography and real crawled post captions.
  - Strict typed error throwing (`AiEnrichmentError('KEY_MISSING')`) when `GEMINI_API_KEY` and `GEMINI_PROXY_URL` are not configured; zero synthetic hallucination fallback.
  - Studio template & palette application with token derivation from design system presets and strict enum/key validation.
  - Immutable version store writing `v{n}.json` (`flag: 'wx'`) and linking latest `site-config.json`. Tested on `@appwebino` (v1 = original Task 3.1 crawl, v2 = studio template/palette update).
  - Mocked HTTP boundary unit tests for AI enricher and studio settings (12 passing tests).
- **Stubbed / Blocked:**
  - Live Gemini API execution remains blocked when `GEMINI_API_KEY` is not present in the runtime environment; the engine cleanly stops and reports `[AiEnrichmentError:KEY_MISSING]`.

---

### 4.3 Real Publishing: Config → Live Site (Task 4.1 — completed 2026-11-25)

**Files:**
- `apps/renderer/src/lib/config-loader.ts` — `getSiteConfig(slug)`: loads any site's current `SiteProjectConfig` from disk storage (`storage/sites/{handle}/`), respecting the immutable version pointed to by `currentVersion` (e.g. `versions/v2.json`). Returns `null` for unknown slugs.
- `apps/renderer/src/middleware.ts` — dynamic hostname & query param extraction (`x-instasite-subdomain`) supporting `{slug}.{BASE_DOMAIN}`, `.appwebino.ir`, `.localhost`, and `?subdomain=`/`?slug=` dev queries. Removed hardcoded `'doctorjabbari'` fallback.
- `apps/renderer/src/app/page.tsx` — dynamic multi-tenant renderer with zero hardcoded sample data. Resolves metadata and SSR markup from `getSiteConfig(subdomain)`. Triggers Next.js `notFound()` if slug is missing or unknown. Emits Schema.org `LocalBusiness` JSON-LD strictly from real config fields (zero invented NAP: telephone, address, and priceRange are omitted when not in real config).
- `apps/renderer/src/app/not-found.tsx` — clean Persian 404 page for unknown slugs or unconfigured domains.
- `apps/renderer/src/app/storage/sites/[...slug]/route.ts` — HTTP static media streamer resolving `/storage/sites/{handle}/assets/*.webp` directly from disk with MIME validation, traversal protection, and immutable cache headers.
- `apps/renderer/src/publisher.ts` & `src/publish-cli.ts` — callable publish action (`publishSite(handle, options)` and `pnpm --filter @instasite/renderer publish:site <handle>`):
  - Compiles static output into `storage/sites/{handle}/published/`: `index.html` (SSR markup with relative asset paths), `manifest.webmanifest` / `manifest.json` (PWA install metadata), `sw.js` (offline service worker), `styles.css` (Tailwind design system styling), and copies local WebP assets to `published/assets/` and `published/storage/sites/{handle}/assets/`.
  - Injects Schema.org `LocalBusiness` JSON-LD strictly from real fields without invented NAP.
  - Updates `config.publish.status = 'live'`, `publish.publishedAt = <ISO timestamp>`, and `publish.publicUrl = https://{slug}.{BASE_DOMAIN}` (persisted back to `site-config.json`).
- `apps/renderer/src/local-proof.ts` — static HTTP server verification script verifying all 7/7 requirements against `@appwebino`.
- `apps/renderer/src/renderer.test.ts` & `src/__tests__/renderer-output.test.ts` — unit tests proving fixture data renders with zero sample strings.

**Real vs. Stubbed State:**
- **What publishing does now (Real):**
  - Fully dynamic rendering path: ANY handle with a `site-config.json` renders its real business name, about text, services, and local WebP assets with the selected template and design-system palette applied.
  - Hardcoded sample fallbacks (`doctor.jabbari`, `doctorjabbari`, `cafe_nemooneh`) have been 100% eliminated from the render path and metadata.
  - Unknown slugs cleanly return 404.
  - Callable publish step writes a complete, offline-capable static PWA bundle (`index.html`, `manifest.webmanifest`, `sw.js`, `styles.css`, local WebP assets) into `storage/sites/{handle}/published/`.
  - Schema.org `LocalBusiness` adheres strictly to NAP purity (no invented phones, addresses, or price ranges).
  - Config publish status is updated with real ISO timestamp and canonical URL `{slug}.{BASE_DOMAIN}` (`BASE_DOMAIN` defaulting to `pwacreat.ir`).
- **What remains for public go-live (Completed in Task 6.1 Package / Owner Actions on Live Server):**
  - **Edge Ingress / Reverse Proxy (Task 6.1: Delivered)**: Production Caddy (`deploy/Caddyfile`) and Nginx (`deploy/nginx.conf`) configs ready to deploy, routing base domain, API, wildcard `{slug}.pwacreat.ir`, and custom domain on-demand TLS.
  - **DNS & Wildcard Routing (Owner Action)**: Owner must point registrar/DNS records (`*.pwacreat.ir`, `@`, and `cname`) to their purchased VPS IP per `DEPLOY.md`.
  - **Automated SSL (Task 6.1: Delivered)**: Caddy on-demand TLS and certbot scripts configured in `deploy/`. Runs automatically once live server and DNS are provisioned.

---

* **How a site is generated today:**
  1. `POST /api/crawl` runs `InstagramCrawlPipeline.run()`.
  2. It instantiates `new InstasiteAiClient({ isMockMode: true })` (forcing mock mode even if env vars are set) and calls `generateFastSite` or `generateCustomSite` to produce a `SiteProjectConfig`.
  3. `store.saveProject(config)` stores the config in `apps/pwa`'s in-memory `Map`.
* **Where output goes:**
  * Config JSON stays in memory inside `apps/pwa/src/lib/store.ts` (`ProjectStore`), but can now be persisted and versioned via `VersionStore` under `storage/sites/{handle}/versions/v{n}.json` and `storage/sites/{handle}/site-config.json`.
  * Images are written by `MediaOptimizer` to `storage/sites/{handle}/assets/*.webp` and served over HTTP by `apps/renderer/src/app/storage/sites/[...slug]/route.ts`.
  * Static published output is generated into `storage/sites/{handle}/published/` containing self-contained `index.html`, PWA manifest, service worker, compiled styles, and local WebP assets.
* **Real publishing vs stubbed:**
  * **Renderer & Static Publisher (Task 4.1): Real.** `apps/renderer` dynamically loads configs from disk, renders without hardcoded sample data, serves local WebP media over HTTP, and provides a callable static publisher producing self-contained PWA sites in `storage/sites/{handle}/published/`.
  * **Public DNS & Server Deployment (Task 4.2 / Phase 6): Remaining.** Public DNS records (`*.pwacreat.ir`), edge web server routing, and public TLS certificates must be configured on the host server.

---

## 5. Data Model & Storage

* **Defined Database Schema (`packages/shared/src/db/schema.ts` & `types.ts`):**
  * Drizzle ORM SQLite tables (`drizzle-orm/sqlite-core`):
    * `projects`: `id`, `handle`, `subdomain` (unique), `customDomain`, `tier` (`fast` | `custom`), `configJson`, `status` (`draft` | `live`), `createdAt`, `updatedAt`.
    * `crawl_cache`: `handle` (PK), `rawDataJson`, `assetsManifestJson`, `expiresAt`.
    * `leads`: `id`, `projectId`, `handle`, `ownerName`, `ownerPhone`, `requestedAction`, `desiredDomain`, `temperature` (`cold` | `warm` | `hot`), `notes`, `createdAt`.
    * `booking_submissions`: `id`, `projectId`, `customerName`, `customerPhone`, `selectedService`, `preferredTime`, `createdAt`.
* **Actual Runtime Storage:**
  * **Persistent Filesystem Storage (Tasks 3.1, 3.2, 4.1):** Versioned JSON configs (`site-config.json`, `versions/v{n}.json`) and crawl cache (`crawl-cache.json`) are stored under `storage/sites/{handle}/`. WebP media assets are saved under `storage/sites/{handle}/assets/`. Static published bundles are output to `storage/sites/{handle}/published/` (see §5.1 below).
  * **In-memory (`apps/pwa/src/lib/store.ts`):** `ProjectStore` in `apps/pwa` holds `Map<string, SiteProjectConfig>`, `LeadDbRecord[]`, and `BookingSubmissionDbRecord[]` on `globalThis.__instasite_store__`. SQLite driver for Drizzle ORM remains to be wired for SaaS user project persistence.
  * **Docker volume:** `docker-compose.yml` mounts `storage-data:/app/storage`.

### 5.1 Publishing — What it Does Now (Task 4.1 — completed 2026-11-25)

**Files changed/added:**
- `apps/renderer/src/app/page.tsx` — Rewritten. Now reads `site-config.json` from the filesystem via `getSiteConfig(slug)`. Returns `notFound()` for unknown slugs (clean 404). Zero hardcoded fallback data; `doctor.jabbari` / `cafe_nemooneh` never appear in the render path.
- `apps/renderer/src/lib/config-loader.ts` — `getSiteConfig(slugOrHandle)` reads `storage/sites/{handle}/site-config.json`, respects `currentVersion` pointer to `versions/v{n}.json`, guards against path traversal, returns `null` on ENOENT.
- `apps/renderer/src/app/api/storage/[...path]/route.ts` — Next.js route handler serving `/storage/sites/{handle}/assets/*.webp` from the monorepo `storage/` directory (path-traversal protected).
- `apps/renderer/next.config.ts` — Adds `/storage/*` → `/api/storage/*` rewrite.
- `apps/renderer/src/app/not-found.tsx` — Clean 404 page (Persian, no sample data).
- `apps/renderer/src/publisher.ts` — `publishSite(handle, options?)`: reads site-config → renders via `ReactDOMServer.renderToStaticMarkup` using the real template + palette → writes `storage/sites/{handle}/published/` with `index.html`, `manifest.webmanifest`, `manifest.json`, `sw.js`, `styles.css`, and all local WebP assets. LocalBusiness JSON-LD populated ONLY from real config fields (no invented NAP/schema). Updates `publish.status = 'live'` and writes `publishedAt` + `publicUrl` to the JSON wrapper.
- `apps/renderer/scripts/publish-site.ts` — Standalone CLI: `tsx scripts/publish-site.ts <handle> [--base-domain=…] [--storage-dir=…]`
- `apps/renderer/src/__tests__/renderer-output.test.ts` — 14-test suite (2 suites): fixture config rendering proves real data appears, no sample data, correct palette; publish step proves `index.html` / manifest / sw carry fixture data and no forbidden strings.

**What @appwebino publish does now (verified 2026-11-25):**
- Site-config at `storage/sites/appwebino/site-config.json` → `template: "modern"`, `paletteId: "navy-silver"` (applied by this session).
- Running `tsx scripts/publish-site.ts appwebino` renders 28 KB of HTML with 12 real service titles, 24 local WebP image references (12 gallery + 12 services), navy-silver tokens (`#0F2744`), no forbidden sample strings.
- Output: `storage/sites/appwebino/published/` — `index.html` (29 KB), `manifest.webmanifest`, `sw.js`, `styles.css`, 20 local WebP assets in `assets/` and `storage/sites/appwebino/assets/` (compat copy for path refs in HTML).
- `publish.status` set to `"live"`, `publicUrl` = `https://appwebino.pwacreat.ir`, timestamp recorded.
- Live renderer (`apps/renderer` Next.js, `?subdomain=appwebino`): HTTP 200, 43 KB body, real @appwebino title confirmed, `#0F2744` navy-silver color confirmed, no `doctor.jabbari` / `cafe_nemooneh`.
- Unknown slug (`?subdomain=xyz-nonexistent-999`) → HTTP 404.

**What remains for public go-live (DNS/hosting — Addressed in Task 6.1 Package):**
1. **DNS wildcard record (Owner step):** `*.pwacreat.ir` (or `*.appwebino.ir`) → server/load-balancer IP (documented in `DEPLOY.md`).
2. **TLS/HTTPS termination:** Caddy automatic HTTPS with On-Demand TLS (`deploy/Caddyfile`) or Nginx + certbot (`deploy/nginx.conf`) provided.
3. **Subdomain routing:** Configured in `deploy/Caddyfile` and `deploy/nginx.conf` routing `{slug}.pwacreat.ir` to `apps/renderer` (port 3001).
4. **Static asset serving:** Direct disk serving for `/storage/` configured in both Caddy and Nginx with 1-year cache headers.
5. **Persistent project database:** Completed in Task 5.1 (`better-sqlite3` + WAL mode + auto-migrations; verified in `deploy/init-db.mjs`).
6. **Service worker caching:** Relative PWA manifest and `sw.js` ready in published output.
7. **Custom domain support:** Handled via Caddy On-Demand TLS and Nginx catch-all ingress block.

---

### 5.2 Custom Domain Connect Mechanism (Task 4.2 — completed 2026-11-25)

**Files added/changed:**
- `packages/shared/src/types.ts` — Extended `SiteProjectConfig` and Zod validation schema with typed `customDomain` fields (`domain`, `status: 'not_set' | 'pending_dns' | 'connected' | 'ssl_active'`, `requestedAt`, `lastCheckedAt`, `dnsRecordsShown`) and backward-compatible `publish.customDomainConfig`.
- `apps/renderer/src/domain/types.ts` — Contracts for domain validation, DNS requirements calculation, DNS lookup results, mockable `DnsResolver`, connect flow params, and verification results.
- `apps/renderer/src/domain/validator.ts` — Strict RFC-compliant domain validation: protocol/path/port stripping, character and label length constraints, two-part ccTLD handling (e.g. `.co.ir`), and apex (`@`) vs subdomain label detection.
- `apps/renderer/src/domain/dns-checker.ts` — Computes DNS requirements from `CUSTOM_DOMAIN_CNAME_TARGET` and `CUSTOM_DOMAIN_A_IP`. If env vars are absent, outputs `'server target not configured yet — Phase 6'` without inventing fake IP addresses or mock hostnames. Performs real DNS resolution via Node.js `dns.promises.resolveCname` and `resolve4` / `lookup`, returning `connected` strictly when DNS actually points at the configured target; otherwise returns `pending_dns` with actual DNS records found.
- `apps/renderer/src/domain/connect.ts` — Implements `connectCustomDomain` (sets `pending_dns`, computes DNS instructions, and saves a new version `v{n}.json` via `VersionStore`) and `verifyAndUpdateCustomDomain` (transitions status to `connected` and saves a new immutable version upon real DNS match).
- `apps/renderer/src/domain/real-dns-proof.ts` & `pnpm --filter @instasite/renderer proof:domain` — Standalone execution script verifying live DNS lookup on real domains (e.g. `appwebino.ir`).
- `apps/renderer/src/domain/domain.test.ts` — 14 unit and integration tests covering domain format validation, DNS requirements generation, mocked DNS resolver verdicts (connected, pending, wrong-target, missing-target), immutable VersionStore persistence, and live network DNS lookup proof.

**Real vs. Stubbed State (Task 4.2):**
- **What custom domain connect does now (Real):**
  - Strict validation of domain strings, normalizing protocols and paths, identifying apex domains vs subdomains.
  - Computing exact CNAME and A DNS records from runtime server configuration (`CUSTOM_DOMAIN_CNAME_TARGET`, `CUSTOM_DOMAIN_A_IP`).
  - Strict error handling when server targets are unconfigured: plainly returns `'server target not configured yet — Phase 6'` with zero records; never invents made-up IPs (e.g. `1.2.3.4`).
  - Real network DNS lookup using Node.js `dns.promises` checking actual live CNAME and A records.
  - Strict verdict logic: only returns `connected` if live DNS genuinely points to the configured target; otherwise returns `pending_dns` and honestly reports what was actually found (e.g. `DNS is pointing elsewhere. Found A: [198.18.0.153]`). No fake `connected` states.
  - Immutable versioning: connecting a domain or transitioning to `connected` creates a new sequential version (`storage/sites/{handle}/versions/v{n}.json`) using `VersionStore`, pointing `site-config.json` at the latest version and leaving previous versions untouched.
- **What goes live ONLY in Phase 6 with the Production Server + Env Values (Honest State):**
  - **Production Edge Ingress / Reverse Proxy (Nginx / Caddy)**: Production server virtual host configuration (`server_name ~^(?P<domain>.+)$;`) matching incoming `Host` headers for connected custom domains and routing to `apps/renderer` or serving `storage/sites/{handle}/published/` static files directly.
  - **Automated SSL Issuance (Let's Encrypt / ACME)**: On-demand TLS certificate generation and renewal for connected custom domains (e.g. Caddy On-Demand TLS or certbot ACME HTTP-01 challenge), transitioning status from `connected` to `ssl_active`.
  - **Production DNS Configuration**: Populating production environment variables (`CUSTOM_DOMAIN_CNAME_TARGET` and `CUSTOM_DOMAIN_A_IP`) with the live server's public ingress address.

---

### 5.3 Real Accounts, Authentication & My Sites API (Task 5.1 — completed 2026-11-25)

**Files added/changed:**
- `packages/shared/src/db/schema.ts` — Added `users`, `sessions`, `otpCodes` tables and `ownerUserId` column on `projects` table with WAL mode and foreign key constraints.
- `packages/shared/src/types.ts` — Added `UserDbRecord`, `SessionDbRecord`, `OtpCodeDbRecord` interfaces; added `ownerUserId` to `SiteProjectConfig`, `SiteProjectConfigSchema`, and `ProjectDbRecord`; added `badge_removal` to `LeadDbRecord.requestedAction`.
- `packages/shared/src/phone.ts` — Iranian mobile number validation and canonical normalization (`normalizeIranianMobile`) strictly checking `^09\d{9}$`, converting Persian/Arabic digits (`۰-۹`, `٠-٩`), and handling `+98`, `0098`, and `98` prefixes.
- `packages/shared/src/auth/crypto.ts` — Cryptographic helpers: 6-digit cryptographically random OTP generation (`crypto.randomInt`), phone-salted SHA-256 OTP hashing, random 64-character session token generation, and SHA-256 session token hashing at rest.
- `packages/shared/src/auth/sms.ts` — Pluggable SMS sender interface (`SmsSender`): `DevOutboxSmsSender` for local dev/testing writing to `storage/sms-outbox.json` without logging codes; `ProductionSmsSender` reading `SMS_PROVIDER` and strictly failing loudly (`SMS provider not configured`) when no provider is set. Zero fake SMS sends, zero logged codes in production.
- `packages/shared/src/db/connection.ts` — SQLite connection manager (`better-sqlite3` + `drizzle-orm`) with automatic self-healing table initialization, DDL migrations, WAL journal mode, and foreign keys.
- `packages/shared/src/db/repository.ts` — `IRepository` abstraction with `SqliteRepository` (real persistent driver) and `InMemoryRepository` (test double). Implements project CRUD, owner linking, user management, session management, and OTP lifecycle. Fallback to disk allows claiming crawled sites (e.g. `@appwebino`) and saving them into SQLite automatically.
- `apps/pwa/src/lib/store.ts` — Migrated `store` from volatile in-memory Map to `PersistentProjectStore` backed by `SqliteRepository`. Exported `InMemoryProjectStore` as an explicit test double.
- `apps/pwa/src/lib/auth.ts` — Session extraction and validation middleware helper from Bearer tokens or `session_token` cookies, plus CORS headers.
- `apps/pwa/src/app/api/auth/otp/route.ts` — `POST /api/auth/otp` handling OTP request (rate-limited, hashed at rest, 2-minute expiry) and OTP verification (max 5 attempts, user creation/lookup, session issuance).
- `apps/pwa/src/app/api/auth/session/route.ts` — `GET /api/auth/session` (session check) and `DELETE /api/auth/session` (logout).
- `apps/pwa/src/app/api/sites/route.ts` — `GET /api/sites` (authenticated user's sites list).
- `apps/pwa/src/app/api/sites/[id]/route.ts` — `GET`, `PUT`, `DELETE /api/sites/:id` (fetch single site, update site, delete owned site).
- `apps/pwa/src/app/api/sites/claim/route.ts` & `[id]/claim/route.ts` — `POST /api/sites/claim` (claim/link existing crawled site on disk or in DB to signed-in user).
- `apps/pwa/next.config.ts` — Configured `serverExternalPackages: ['better-sqlite3', 'sharp']`.
- `apps/pwa/src/__tests__/auth-and-sites.test.ts` & `packages/shared/src/auth.test.ts`, `repository.test.ts` — Comprehensive test suites proving the entire flow, negative tests, and @appwebino claim.

**What is Real Now:**
1. **Real SQLite Persistence:** `better-sqlite3` is wired to the Drizzle schema behind `SqliteRepository`. Data persists across restarts in `storage/instasite.db`. `InMemoryRepository` / `InMemoryProjectStore` is kept strictly as a test double.
2. **Iranian Mobile & OTP Auth:** Real normalisation of Iranian numbers (+98, ۰۹, etc.), 6-digit OTP generation, SHA-256 hashed at rest, 2-minute expiry, max 5 failed attempts limit, 60-second cooldown per number.
3. **Pluggable SMS Sender:** In dev/test, codes are written to `storage/sms-outbox.json` and inspectable via test helpers. In production, unconfigured SMS fails loudly with an error; no OTP codes are logged in production.
4. **My Sites API & Strict Ownership Auth:** Fully functional authenticated API (`/api/auth/otp`, `/api/auth/session`, `/api/sites`, `/api/sites/:id`, `/api/sites/claim`).
   - Private management and inspection of site configurations belongs strictly to the authenticated `/api/sites` API (`GET`, `PUT`, `DELETE /api/sites/:id` all strictly require authentication with `401` and verify site ownership with `403` for non-owners). Public visitor viewing of live sites is served strictly by `apps/renderer` and published static bundles (`storage/sites/:handle/published/`), never through raw unauthenticated management API routes.
5. **Real Crawl Linking (@appwebino):** Real crawled site on disk (`storage/sites/appwebino/site-config.json`) is seamlessly claimed, linked to `ownerUserId`, persisted in SQLite, and returned via `GET /api/sites`.

**Corrected Endpoint Auth Table (Task 5.1 QA Fix):**

| Method | Path | Auth Requirement | Ownership Requirement | Unauthenticated | Non-Owner |
|---|---|---|---|---|---|
| `POST` | `/api/auth/otp` | Public | N/A | Allowed | Allowed |
| `GET` | `/api/auth/session` | Optional | N/A | `{ authenticated: false }` | Allowed |
| `DELETE` | `/api/auth/session` | Optional | N/A | Clears cookie | Allowed |
| `GET` | `/api/sites` | **Required** | Scoped to `auth.user.id` | `401 Unauthorized` | N/A (lists only owned) |
| `GET` | `/api/sites/:id` | **Required** | `project.ownerUserId === auth.user.id` | `401 Unauthorized` | `403 Forbidden` |
| `PUT` | `/api/sites/:id` | **Required** | `project.ownerUserId === auth.user.id` | `401 Unauthorized` | `403 Forbidden` |
| `DELETE` | `/api/sites/:id` | **Required** | `project.ownerUserId === auth.user.id` | `401 Unauthorized` | `403 Forbidden` |
| `POST` | `/api/sites/claim` | **Required** | Links to `auth.user.id` | `401 Unauthorized` | N/A (claims to user) |

**QA Test Coverage:**
- `Happy Path: Request OTP → Read Outbox → Verify → Session → Link @appwebino → List Shows It`: full dev outbox flow end-to-end.
- `Negative Test: Reject invalid phone numbers`: rejects non-mobiles and landlines with 400.
- `Negative Test: Rate limit when requesting OTP twice within 60s`: rejects spam with 429 (`retryAfter: 60`).
- `Negative Test: Wrong OTP code decrements attempts and rejects after 5 failures`: attempts countdown and 429 lock.
- `Negative Test: Reject expired OTP code (400, no session issued)`: verifies code past 2-minute expiry is rejected with 400 with no session created.
- `Negative Test: Unauthenticated access to My Sites returns 401`: verifies `/api/sites` and `/api/sites/claim` reject unauthenticated requests.
- `Negative Test: Site endpoint auth — 401 unauthenticated and 403 non-owner`: verifies `GET`, `PUT`, and `DELETE` on `/api/sites/:id` reject unauthenticated requests with 401 and cross-user snooping with 403.

**SMS Provider Decision Still Open (Owner's Call):**
- Production SMS delivery requires a contracted SMS provider (e.g. Kavenegar, Ghasedak, FarazSMS).
- When the owner selects the provider and provides the production key (e.g. `SMS_PROVIDER=kavenegar`, `KAVENEGAR_API_KEY=...`, `KAVENEGAR_OTP_TEMPLATE=...`), the provider adapter will execute real HTTP calls.
- Per strict instructions, no fake provider keys or mock providers were invented; without `SMS_PROVIDER` configured in production, the API deliberately fails loudly (`SMS provider not configured`).

**Frontend Switch from Dexie / isMockMode (Task 5.2 — completed 2026-11-25):**
- Completed in Task 5.2. `apps/pwacreat-web` now directly calls the real authenticated API (`apps/pwa`) endpoints using a typed `ApiClient` (`apps/pwacreat-web/src/lib/api.ts`).
- **Session Carrying:** Carried via both `Authorization: Bearer <token>` in request headers and `session_token` HTTP-only cookies (`credentials: 'include'`). Dynamic CORS header reflection (`getCorsHeaders`) added to `apps/pwa/src/lib/auth.ts` with `Access-Control-Allow-Credentials: true`.
- **Login Flow:** Real OTP login flow in `MySitesScreen.tsx`: Iranian mobile input (`normalizeIranianMobile`) → request OTP → 6-digit code entry → session established. Shows real Persian error messages (cooldown 429, wrong code 400 with attempts countdown, expired code 400). In dev mode, developer retrieves code from `storage/sms-outbox.json`; the UI never exposes the OTP code.
- **My Sites Dashboard:** Calls `GET /api/sites`, displaying real owned sites (real title, `@handle`, live/draft status badge, domain, and Jalali updated date). Honest empty state when user owns 0 sites. Unauthenticated access (401) smoothly transitions back to login view.
- **Removed Forced Mock Data:** Removed `CANONICAL_SAMPLE_DATA` auto-seeding from `lib/db.ts` (`initializeDatabase()`); Dexie acts strictly as an explicit offline cache and never shadows server truth.
- **Site Opening:** Clicking preview or edit in studio from My Sites loads the site's full real config from `GET /api/sites/:id` via `api.getSite(id)` and maps it cleanly to `SiteData` via `projectToSiteData`.
- **Claim Action:** Inline claim form allows claiming an existing crawled site on disk (such as `@appwebino`) via `POST /api/sites/claim`.
- **Automated Tests:** 9 tests in `apps/pwacreat-web/src/__tests__/`:
  - `api-client.test.ts`: 8 unit tests covering token lifecycle, Authorization header attachment, cookie credentials, and typed error mapping (400, 401, 403, 429).
  - `flow-real-api.test.ts`: Real automated end-to-end integration flow test verifying OTP request, reading dev outbox `storage/test-frontend-outbox.json`, verifying session, claiming `@appwebino`, and asserting `GET /api/sites` and `GET /api/sites/:id` return the real `@appwebino` configuration.

### 5.4 Plans & Payment Gateway Mechanism (Task 5.3 — completed 2026-11-25)

**Files added/changed:**
- `packages/shared/src/types.ts` — Added billing domain types: `OrderStatus`, `EntitlementStatus`, `PlanLimits`, `PlanDefinition`, `OrderDbRecord`, `EntitlementDbRecord`.
- `packages/shared/src/db/schema.ts` — Added `orders` and `entitlements` SQLite tables via Drizzle ORM with foreign key constraints to `users` and `projects`.
- `packages/shared/src/db/connection.ts` — DDL migration script auto-creating `orders` and `entitlements` tables and their lookup indexes (`idx_orders_user`, `idx_orders_project`, `idx_orders_authority`, `idx_orders_status`, `idx_entitlements_project`, `idx_entitlements_user`, `idx_entitlements_status`).
- `packages/shared/src/billing/plans.ts` — Plan definitions (`starter`, `pro`, `business`) and `getPlans()` / `getPlanById()`. Prices come **strictly** from runtime configuration (`PLANS_CONFIG` env var or `plans-config.json`); zero hardcoded prices anywhere. Plans without configured prices exist but have `priceToman: null`, `purchasable: false`, and state so plainly.
- `packages/shared/src/billing/gateway.ts` — Pluggable `PaymentGateway` interface:
  - `UnconfiguredPaymentGateway`: fails loudly (`payment gateway not configured`) when gateway is unset or credentials are missing.
  - `TestPaymentGateway`: clearly-labelled test adapter simulating payment round-trip for automated tests; strictly refuses to load or run in production (`NODE_ENV=production`).
  - `getPaymentGateway()`: resolves configured gateway adapter with production safeguards.
- `packages/shared/src/db/repository.ts` — Extended `IRepository`, `SqliteRepository` (real SQLite driver), and `InMemoryRepository` (test double) with full order lifecycle (`createOrder`, `getOrderById`, `getOrderByAuthority`, `listOrdersForUser`, `updateOrder`) and entitlement activation (`createEntitlement`, `getEntitlementById`, `getActiveEntitlementForProject`, `getEntitlementByOrderId`).
- `packages/shared/src/index.ts` — Exported billing plans and gateway modules.
- `apps/pwa/src/lib/store.ts` — Delegated orders and entitlements methods to underlying persistent repository on `PersistentProjectStore`.
- `apps/pwa/src/app/api/billing/plans/route.ts` & `apps/pwa/src/app/api/plans/route.ts` — `GET /api/billing/plans`: lists plans with `purchasable` flag and configured price or `null`.
- `apps/pwa/src/app/api/billing/orders/route.ts` — `POST /api/billing/orders`: creates order with amount locked in from config; strictly requires authentication (`401`) and site ownership (`403`); refuses unpurchasable plans (`400`). `GET /api/billing/orders`: lists user's orders.
- `apps/pwa/src/app/api/billing/pay/route.ts` — `POST /api/billing/pay`: starts payment via pluggable gateway; fails loudly if unconfigured (`503`); saves gateway authority on order.
- `apps/pwa/src/app/api/billing/callback/route.ts` — `GET` & `POST /api/billing/callback`: payment callback handler verifying payment with gateway, re-checking callback amount against order amount, updating order to `paid`, activating entitlement, and redirecting or returning JSON. Replayed callbacks are idempotent.
- `apps/pwa/src/app/api/sites/[id]/entitlement/route.ts` — `GET /api/sites/:id/entitlement`: returns active entitlement and feature limits for an owned site; requires auth (`401`) and ownership (`403`).
- `packages/shared/src/billing.test.ts` — 9 unit tests covering plan loading, price omission handling, unconfigured gateway errors, test gateway round-trip, tampered amount rejection, and production refusal.
- `apps/pwa/src/__tests__/billing-and-payments.test.ts` — 10 integration tests covering the complete round-trip, negative tests (wrong amount, unauthenticated, unpurchasable plan, foreign site ownership, unconfigured gateway, production test refusal), and idempotency.

**What is Real Now:**
1. **Config-Driven Pricing:** No prices are invented or hardcoded. Prices in Toman are loaded strictly from `PLANS_CONFIG`. Any plan without a configured price is marked `purchasable: false` and attempts to order it return `400 Bad Request` with an honest Persian error.
2. **Orders & Entitlements Lifecycle:** Orders table stores `userId`, `projectId`, `planId`, locked-in `amountToman`, status (`pending_payment`, `paid`, `failed`, `expired`), gateway authority, and reference ID. Entitlements are created and activated **ONLY** after verified payment.
3. **Pluggable Payment Gateway:** Pluggable interface with an `UnconfiguredPaymentGateway` that fails loudly (`payment gateway not configured`) in production when unset, and a `TestPaymentGateway` that strictly refuses to execute if `NODE_ENV=production`.
4. **Tamper Protection & Strict Amount Checking:** In callbacks, the received amount is strictly checked against the order's locked-in amount. Any mismatched or tampered amount fails the order and never activates an entitlement.
5. **Idempotency:** Replaying a callback for an already paid order returns success and the existing entitlement without duplicate activation.
6. **Strict Ownership:** Users can only create orders and inspect entitlements for sites they own (`401` unauthenticated, `403` non-owner).

**The Two Owner Decisions Still Open (Owner's Call):**
1. **Real Plan Prices in Toman (`PLANS_CONFIG`):**
   - The owner must decide the commercial price in Toman for each plan (e.g. Pro: `490,000` Toman, Business: `1,200,000` Toman).
   - Once decided, this is passed via `PLANS_CONFIG='{"pro": 490000, "business": 1200000}'` or in `storage/plans-config.json`.
   - Zero hardcoded prices exist in the codebase.
2. **Real Payment Gateway Selection (e.g. ZarinPal, IDPay, NextPay):**
   - The owner must choose a licensed Iranian payment gateway and obtain a merchant ID / terminal key.
   - When selected (e.g. ZarinPal), configure `PAYMENT_GATEWAY=zarinpal` and `ZARINPAL_MERCHANT_ID=...`.
   - No mock gateway accounts or fake merchant keys were invented.

**What Go-Live Needs for Billing:**
1. Populate production `PLANS_CONFIG` with real Toman prices.
2. Contract with a payment gateway provider (e.g. ZarinPal), obtain merchant credentials, and set `PAYMENT_GATEWAY` and merchant environment variables.
3. Wire the frontend plans & upgrade UI screen in `apps/pwacreat-web` to call `GET /api/billing/plans`, `POST /api/billing/orders`, and `POST /api/billing/pay` (left for a later task as no UI redesign was in scope for Task 5.3).

### 5.5 Production Deployment Package (Task 6.1 — completed 2026-11-25)

**Files added/configured:**
- `deploy/.env.production.example` & `.env.production.example` — Complete production environment template listing EVERY variable across apps (`BASE_DOMAIN`, `PORT`, `PORT_PWA`, `PORT_RENDERER`, `CUSTOM_DOMAIN_CNAME_TARGET`, `CUSTOM_DOMAIN_A_IP`, `GEMINI_API_KEY`, `SMS_PROVIDER`, `KAVENEGAR_API_KEY`, `KAVENEGAR_OTP_TEMPLATE`, `SMS_DEV_MODE=false`, `PAYMENT_GATEWAY`, `ZARINPAL_MERCHANT_ID`, `PAYMENT_CALLBACK_URL`, `PLANS_CONFIG`, `SQLITE_DB_PATH`, `STORAGE_BASE_DIR`, `STORAGE_DIR`, `OTP_SECRET_SALT`, `SESSION_SECRET_SALT`, `VITE_API_BASE_URL`) with safe placeholder values and no real secrets.
- `deploy/Caddyfile` — Production Caddy reverse proxy configuration routing:
  - Base domain (`pwacreat.ir`, `www.pwacreat.ir`): `/api/*` and `/studio/*` to `apps/pwa` (port 3000), static media to `storage/`, and SPA root to `apps/pwacreat-web/dist` with `try_files {path} /index.html`.
  - Subdomain wildcard (`*.pwacreat.ir`): reverse-proxying customer sites to `apps/renderer` (port 3001) while preserving the `Host` header.
  - Custom domain ingress hook (Task 4.2): `:443` catch-all block with Caddy `on_demand_tls` for automatic Let's Encrypt certificate issuance, routing custom domain traffic directly to `apps/renderer` (port 3001).
- `deploy/nginx.conf` — Alternative production Nginx reverse proxy configuration with full upstream definitions, certbot instructions, SSL parameters, static caching, and custom domain ingress catch-all block.
- `deploy/ecosystem.config.cjs` — PM2 ecosystem definition for `instasite-pwa` (port 3000) and `instasite-renderer` (port 3001) with auto-restart, exponential backoff, memory caps, log paths, and graceful reload support.
- `deploy/systemd/instasite-pwa.service`, `instasite-renderer.service`, `instasite.target` — Standard Linux systemd unit definitions with `Restart=always`, `RestartSec=3`, `EnvironmentFile`, and security sandboxing.
- `deploy/init-db.mjs` & `deploy/init-db.ts` — Idempotent database initialization and migration verification script confirming WAL journal mode, foreign key enforcement, and existing records across all 9 tables.
- `deploy/deploy.sh` & `deploy/deploy.ps1` — Idempotent deployment automation scripts executing prerequisite checks, storage setup, dependency installation, database migration, production building, service restarts, and curl health-checks.
- `deploy/ROLLBACK.md` — Zero-downtime update and emergency rollback runbook with git tag revert, online SQLite backup/restore, and PM2 reload procedures.
- `deploy/production-proof.ts` — Automated production-mode test runner proving adapter refusals and live server health checks locally.
- `DEPLOY.md` — Complete production go-live runbook with step-by-step instructions for the owner, explicitly marking every `[OWNER-ONLY INPUT]`.

**What is Real & Proven in Production Mode (Task 6.1 Local Proof):**
1. **SMS Dev Outbox OFF in Production:** Under `NODE_ENV=production` and `SMS_DEV_MODE=false`, `getSmsSender()` resolves to `ProductionSmsSender`. Calling `sendOtp()` without configured provider throws `SMS provider not configured`, and zero codes are written to `storage/sms-outbox.json`.
2. **PAYMENT_GATEWAY=test Refused in Production:** Under `NODE_ENV=production`, configuring `PAYMENT_GATEWAY=test` throws `Error: Test payment gateway cannot be used in production (NODE_ENV=production)`. Unset gateway safely falls back to `UnconfiguredPaymentGateway` which rejects transactions loudly.
3. **Production Builds:**
   - `apps/pwa`: Next.js production build (`.next/BUILD_ID` = `ZFAjPuMg-wuaLLC7D79D_`)
   - `apps/renderer`: Next.js production build (`.next/BUILD_ID` = `m-TLObD5xHkmcFzit_3Bc`)
   - `apps/pwacreat-web`: Vite production build (`dist/index.html` = 2,657 bytes, containing `<div id="root">`)
4. **Live Health-Checks:**
   - PWA API: `GET http://127.0.0.1:3000/api/auth/session` -> HTTP 200 `{"authenticated":false}`
   - Renderer: `GET http://127.0.0.1:3001/?subdomain=appwebino` (Host: `appwebino.pwacreat.ir`) -> HTTP 200 (44,151 bytes), renders real "اپوبینو" brand, modern template, navy-silver palette, Schema.org LocalBusiness JSON-LD, zero forbidden sample strings.
   - Frontend SPA: `GET http://127.0.0.1:5173/` -> HTTP 200, valid SPA bundle.

**The Exact Owner-Only Inputs for Go-Live:**
1. **Production Server / VPS:** Public IPv4 address (`CUSTOM_DOMAIN_A_IP`), SSH access, Ubuntu 22.04/24.04 LTS.
2. **Domain Registrar / DNS Panel:** DNS records on `pwacreat.ir` (`*` wildcard A record to server IP, `@` apex A record, `cname` target).
3. **Gemini API Key (`GEMINI_API_KEY`):** Live API key from Google AI Studio.
4. **SMS Gateway Credentials (`SMS_PROVIDER`, `KAVENEGAR_API_KEY`, `KAVENEGAR_OTP_TEMPLATE`):** Contracted provider key and verified OTP template.
5. **Payment Gateway Merchant Credentials (`PAYMENT_GATEWAY`, `ZARINPAL_MERCHANT_ID`):** Merchant ID from licensed Iranian payment gateway.
6. **Commercial Plan Pricing (`PLANS_CONFIG`):** Toman pricing string (e.g. `{"starter":0,"pro":490000,"business":1200000}`).
7. **Security Salts (`OTP_SECRET_SALT`, `SESSION_SECRET_SALT`):** Random 64-hex salts generated via `openssl rand -hex 32`.

---

## 6. Env & Secrets

Expected environment variable names (values omitted):

* `PLANS_CONFIG` — JSON string (or path to a JSON file) defining prices in Toman for plans (e.g. `{"pro": 490000, "business": 1200000}`). If omitted, plans exist but are not purchasable.
* `PLANS_CONFIG_PATH` — Optional explicit file path to JSON file defining plan prices.
* `PAYMENT_GATEWAY` — Payment gateway identifier: `test` (strictly non-production only) or real gateway identifier (e.g. `zarinpal`). If unset or merchant credentials missing, payment creation fails loudly.
* `ZARINPAL_MERCHANT_ID` — Merchant ID for ZarinPal payment gateway (Owner decision pending).
* `PAYMENT_CALLBACK_URL` — Optional base URL for payment callback redirection.


* `VITE_API_BASE_URL` — Base URL of the backend API for `apps/pwacreat-web` (e.g. `http://localhost:3000`). If omitted, Vite dev server proxies `/api` requests to `http://localhost:3000`.
* `NEXT_PUBLIC_API_BASE_URL` — Alternative environment variable for API base URL recognized by `ApiClient`.
* `CUSTOM_DOMAIN_CNAME_TARGET` — Hostname target for custom domain CNAME records (e.g. `cname.pwacreat.ir`), computed by the domain connect flow in Task 4.2.
* `CUSTOM_DOMAIN_A_IP` — IPv4 address for apex custom domain A records, computed by the domain connect flow in Task 4.2.
* `GEMINI_API_KEY` — Gemini API key used by `workers/gemini-proxy`, referenced in `docker-compose.yml` and `InstasiteAiClient` mock-mode detection.
* `INTERNAL_SECRET` — Shared secret header (`X-Internal-Secret`) between `InstasiteAiClient` (`apps/pwa`) and `workers/gemini-proxy`.
* `GEMINI_PROXY_URL` — URL of the Gemini proxy endpoint (defaults to `http://localhost:8787/api/generate` in `InstasiteAiClient`; set to `http://instasite-proxy:8787/api/generate` in `docker-compose.yml`).
* `GEMINI_MODEL` — Model name for `workers/gemini-proxy` (defaults to `gemini-3.8-flash` in `wrangler.toml` and `docker-compose.yml`).
* `GEMINI_API_ENDPOINT` — Declared in `workers/gemini-proxy/wrangler.toml` `[vars]` (note: `workers/gemini-proxy/src/index.ts` currently constructs the URL directly).
* `NODE_ENV` — Checked in `apps/pwa/src/lib/store.ts` and set to `production` in `Dockerfile` / `docker-compose.yml`.

---

## 7. Gaps vs the `pwacreat-web` Frontend

`apps/pwacreat-web` is now wired to the real authentication and My Sites API (Task 5.2), and `apps/pwa` POST `/api/crawl` is now wired to the real crawl pipeline and publishing (Task 6.2). The remaining gaps across the workspace are:

1. **Real Profile Crawl & Progress Streaming: COMPLETED (Task 6.2)**
   * Backend `/api/crawl` is wired directly to `InstagramCrawlPipeline` -> `crawlResultToSiteConfig` with live Instagram crawling by default (`CRAWL_MOCK=true` required for mock mode).
   * Crawler errors (`HANDLE_NOT_FOUND` [404], `PRIVATE_ACCOUNT` [403], `RATE_LIMITED` [429], `NETWORK_ERROR` [502]) surface cleanly as typed errors.
2. **Real Media Extraction & HTTP Asset Serving: COMPLETED (Tasks 2.2, 4.1 & 6.2)**
   * MediaOptimizer produces local `.webp` assets (`/storage/sites/{handle}/assets/*.webp`), eliminating all external `cdninstagram.com` URLs.
   * `apps/renderer` serves local assets over HTTP with cache headers.
3. **Data Model & Copy Rules Mismatch (`SiteData` vs `SiteProjectConfig`):**
   * `projectToSiteData` adapter in `apps/pwacreat-web/src/lib/api.ts` bridges this for My Sites and Studio loading.
4. **Persistent Site Build & Live Subdomain Publishing: COMPLETED (Tasks 4.1 & 6.2)**
   * `POST /api/sites/:id/publish` updates project publish status to `live`, synchronizes `site-config.json` on disk, and `apps/renderer` dynamically serves published sites by subdomain slug with zero sample data.
5. **My-Sites Management (`MySitesScreen`) & Persistence: COMPLETED (Tasks 5.1 & 5.2)**
   * Backend API and SQLite persistence completed in Task 5.1 (`better-sqlite3` driver, `users`, `sessions`, `otp_codes` tables, `ownerUserId` site ownership).
   * Frontend integration completed in Task 5.2 (`apps/pwacreat-web` `ApiClient`, `MySitesScreen.tsx` OTP login and dashboard, `flow-real-api.test.ts` proof).
6. **API Gateway / CORS: COMPLETED (Task 5.2)**
   * `apps/pwa` API routes now provide CORS headers with credentials support (`getCorsHeaders`), and `apps/pwacreat-web/vite.config.ts` includes `/api` proxy targeting `http://localhost:3000` (configurable via `VITE_API_BASE_URL`).

---

## 8. End-to-End Product Flow Verification (Task 6.2 - completed 2026-11-25)

### 8.1 Summary of Changes
- **POST `/api/crawl` Real Wiring:** `apps/pwa/src/app/api/crawl/route.ts` is now permanently connected to the real `InstagramCrawlPipeline` and `crawlResultToSiteConfig`. Mock mode is strictly guarded behind `process.env.CRAWL_MOCK === 'true'` and is never the default.
- **Typed Error Surfacing:** Crawler errors from `InstagramCrawlPipeline` are mapped to typed HTTP responses:
  - `HANDLE_NOT_FOUND` → HTTP 404 with `{ success: false, code: 'HANDLE_NOT_FOUND', error: '...' }`
  - `PRIVATE_ACCOUNT` → HTTP 403 with `{ success: false, code: 'PRIVATE_ACCOUNT', error: '...' }`
  - `RATE_LIMITED` → HTTP 429 with `{ success: false, code: 'RATE_LIMITED', error: '...' }`
  - `NETWORK_ERROR` / `PARSE_ERROR` → HTTP 502 with `{ success: false, code: '...', error: '...' }`
- **Publish API Route:** Added `POST /api/sites/[id]/publish/route.ts` in `apps/pwa` to transition sites to `status: 'live'`, record `publishedAt` and `publicUrl`, and synchronize the published configuration to `storage/sites/{handle}/site-config.json` for renderer consumption.
- **Studio Sync:** Updated `PUT /api/sites/[id]/route.ts` in `apps/pwa` to synchronize updated design/business properties directly to `storage/sites/{handle}/site-config.json`.

### 8.2 Automated E2E Test Suite (`apps/pwa/src/__tests__/e2e-product-flow.test.ts`)
Driving the real flow against `@appwebino`:
1. **Step 1 (OTP Request & Verify):** Requests OTP for Iranian mobile (`09127778899`), reads 6-digit code from dev outbox (`storage/test-e2e-outbox.json`), verifies code, and verifies authenticated session via `GET /api/auth/session`.
2. **Step 2 (Negative Error Surfacing):** Calls `POST /api/crawl` with non-existent handle (`non_existent_fake_handle_998877665544`) and asserts typed HTTP 404 `HANDLE_NOT_FOUND` response with Persian error message.
3. **Step 3 (Live Crawl against `@appwebino`):** Drives `POST /api/crawl` with `{ handle: 'appwebino' }`.
   - **Execution Result: LIVE CRAWL.** The crawl executed live against Instagram servers, extracting real profile information (`طراحی سایت و سئو |اپ وبینو (appwebino)`), downloading and optimizing 12 real posts into local `.webp` assets in `storage/sites/appwebino/assets/`, asserting 0 external `cdninstagram.com` or `fbcdn.net` URLs. (Committed fixture fallback was not needed, though supported via `allowCacheFallback: true` if HTTP 429 occurs).
4. **Step 4 (Site Listing):** Asserts `GET /api/sites` for the authenticated session returns the freshly crawled `@appwebino` project linked to the authenticated user.
5. **Step 5 (Studio Modification):** Applies a studio change via `PUT /api/sites/:id` updating `business.tagline` to `"استودیوی تخصصی طراحی وب‌اپلیکیشن و راهکارهای آنلاین"` and `design.paletteId` to `"navy-silver"`.
6. **Step 6 (Publish via API):** Publishes the site via `POST /api/sites/:id/publish`. Verifies `publish.status === 'live'` and `publishedAt` timestamp.
7. **Step 7 (Renderer Subdomain Serving):** Loads the configuration from disk (`getSiteConfig('appwebino')`), renders SSR markup via `SiteRenderer`, asserting:
   - Real brand title is rendered: `طراحی سایت و سئو |اپ وبینو (appwebino)`
   - Studio change tagline is rendered: `استودیوی تخصصی طراحی وب‌اپلیکیشن و راهکارهای آنلاین`
   - Real service count matches config (12 services)
   - Zero hardcoded sample data (`doctor.jabbari`, `cafe_nemooneh`) in the rendered HTML.

### 8.3 Manual Smoke Pass (`apps/pwacreat-web`)
Driven via automated headless Chrome CDP session against the live dev servers (`apps/pwa` on port 3005, `apps/pwacreat-web` on port 5173):
- **Evidence Screenshots Captured (`docs/screenshots/`):**
  1. `01-start-screen.png` (101 KB) — Start screen with editorial hero and `@appwebino` input.
  2. `02-building-screen.png` (85 KB) — 3-step pipeline progress animation ("دریافت پروفایل", "استخراج کاتالوگ", "چیدمان وب‌اپلیکیشن PWA").
  3. `03-live-preview.png` (100 KB) — Live preview screen displaying generated site in mobile viewport.
  4. `04-login-screen.png` (50 KB) — My Sites login screen requesting Iranian mobile number for OTP.
  5. `05-my-sites-dashboard.png` (81 KB) — Authenticated My Sites dashboard displaying user profile, active site count, and `@appwebino` site card with Live badge and management controls.


## 9. Admin Panel — Owner Operations & Access Control (Task 7.1 - completed 2026-11-25)

### 9.1 Summary of Changes
- **Admin Access Control & Guard (`ADMIN_PHONES`):**
  - Configured via `ADMIN_PHONES` env allowlist (comma-separated Iranian mobile numbers).
  - All phone numbers are strictly normalized using `normalizeIranianMobile` (handling Persian numerals, spaces, `+98`, `0098`, `98`).
  - Strict guard enforcement:
    - Unauthenticated requests (no session) return HTTP 401 Unauthorized (`UNAUTHORIZED`).
    - Authenticated non-admin users (phone not in allowlist) return HTTP 403 Forbidden (`FORBIDDEN`).
    - When `ADMIN_PHONES` is unset or empty, admin is fully closed (HTTP 403 for all), and the system logs once at startup: `[admin-auth] ADMIN_PHONES is unset or empty: admin access is fully closed (403 for all).`
  - Protection applied across both SSR/UI routes (`/admin`) and API routes (`/api/admin/*`).
- **Unified Verified-Payment Fulfillment Path (`fulfillPaidOrder` in `apps/pwa/src/lib/fulfillment.ts`):**
  - Shared between gateway payment callbacks (`POST /api/billing/callback`) and admin manual confirmations (`POST /api/admin/orders/:id/mark-paid`).
  - Updates order status to `paid`, sets `paidAt` and `gatewayRefId`.
  - For admin confirmations, records `source: 'admin-manual'` and the admin's `userId` in `entitlements.featuresJson._meta`. Direct DB inserts bypassing this path are strictly prohibited.
  - Fully idempotent: replayed callbacks or repeated admin clicks on `mark-paid` never double-activate or create duplicate entitlements.
- **Site Unpublish Action (`POST /api/admin/sites/:id/unpublish`):**
  - Flips `publish.status` back to `'draft'` in the SQLite database (`projects` table and JSON config).
  - Synchronizes changes to `storage/sites/{handle}/site-config.json` and clears any static `published/` folder on disk so the renderer stops serving it as live.
- **Admin API Endpoints (`apps/pwa/src/app/api/admin/*`):**
  - `GET /api/admin/overview`: returns counts of users, sites (by status: live, draft, total), orders (by status: paid, pending_payment, failed, expired, total), active entitlements, and total revenue of paid orders in Toman.
  - `GET /api/admin/users`: paginated list of users with their associated site counts (`siteCount`).
  - `GET /api/admin/sites`: paginated list of sites with filters for `status` (`all` / `live` / `draft`) and search by `handle` or subdomain.
  - `GET /api/admin/orders`: paginated list of orders with filter by `status` (`all`, `pending_payment`, `paid`, `failed`, `expired`).
  - `POST /api/admin/sites/:id/unpublish`: unpublish action with confirmation and renderer sync.
  - `POST /api/admin/orders/:id/mark-paid`: manual confirmation for offline payments via the shared fulfillment path.
- **Admin UI (`apps/pwa/src/app/admin/page.tsx`):**
  - Minimal, functional dashboard adhering to product design tokens: emerald `#0E7A5F`, Vazirmatn font, RTL orientation, and Persian numerals for counts and currency amounts.
  - Overview metric cards: Total Users, Sites (Live vs Draft), Orders (Paid vs Pending), Active Entitlements, Total Revenue.
  - Interactive tabs for Sites, Orders, and Users tables with real-time status badges, filters, search inputs, and pagination.
  - Confirmation modals for destructive and financial actions (`unpublish` and `mark-paid`).

### 9.2 Automated Test Suite (`apps/pwa/src/__tests__/admin-panel.test.ts`)
- **1. Access Control & Guard Negatives:**
  - `Negative: Unset ADMIN_PHONES closes admin completely and logs once (returns 403 even for authenticated users)`: PASS
  - `Negative: Unauthenticated request (no session token) returns 401 Unauthorized`: PASS
  - `Negative: Authenticated non-admin user gets 403 Forbidden`: PASS
  - `Allowlist parsing: Normalizes Persian digits, spaces, and international prefixes (+98)`: PASS
  - `All /api/admin/* endpoints enforce the guard strictly`: PASS
- **2. Overview Counts & Metrics against Seeded Data:**
  - `GET /api/admin/overview: Returns exact counts and revenue sum in Toman`: PASS (asserted exact counts: 3 users, 2 live sites, 1 draft site, 2 paid orders, 1 pending order, 1 failed order, 2 active entitlements, and 3,500,000 Toman revenue)
  - `GET /api/admin/users: Returns paginated list with site counts per user`: PASS
  - `GET /api/admin/sites: Filters by status and handle`: PASS
  - `GET /api/admin/orders: Filters by order status`: PASS
- **3. Mark-Paid Action (Offline Payments via Shared Path & Idempotency):**
  - `Manually confirms offline payment: updates order, creates entitlement via shared path with admin metadata`: PASS (verified `_meta.source === 'admin-manual'` and `_meta.adminUserId`)
  - `Idempotent on repeat: Repeated confirmation does not duplicate entitlement`: PASS
  - `Negative: Non-existent order returns 404`: PASS
- **4. Unpublish Action:**
  - `Unpublish site: Flips publish.status back to draft in DB and on disk so renderer stops serving it as live`: PASS (verified DB status `draft`, disk config status `draft`, and cleared `published/` folder)
  - `Negative: Non-existent site returns 404`: PASS


## 10. Backup & Error Monitoring (Task 7.2 - completed 2026-11-25) [ROADMAP FINAL TASK]

### 10.1 Summary of Changes
- **Production Data Protection Strategy:**
  - Guaranteed full, consistent protection of live production state: SQLite database (`storage/instasite.db` covering users, projects, orders, entitlements) and site configurations and assets (`storage/sites/`).
- **Consistent Backup Script (`scripts/backup.mjs`):**
  - Node ES module with zero additional dependencies, running via Node 20+.
  - Uses better-sqlite3 Online Backup API (`db.backup(...)`) ensuring consistent, page-level snapshotting of live WAL database into a clean standalone SQLite file (avoiding corrupted raw live WAL copies).
  - Recursively backs up `storage/sites/`.
  - Generates comprehensive `manifest.json` in each backup containing: ISO 8601 timestamp, application version from `package.json`, database file size in bytes, and breakdown of file counts.
  - Configurable retention pruning: keeps the newest 14 backups by default (`BACKUP_KEEP` env var), automatically pruning older timestamped folders.
- **Safe Disaster Recovery Restore Script (`scripts/restore.mjs`):**
  - Strict safety check: strictly refuses execution unless explicit `--yes` confirmation flag is passed.
  - Validates `manifest.json` presence, schema, and database integrity (`PRAGMA quick_check`) before touching target storage.
  - Clears stale `-wal` and `-shm` files to prevent write-ahead log contamination.
  - Restores standalone SQLite DB to `storage/instasite.db` and restores `storage/sites/` tree cleanly.
- **Shared Structured JSON Logger (`packages/shared/src/log.ts`):**
  - Formats every event as a single structured JSON line: `timestamp`, `level`, `scope`, `message`, `error` message and stack trace (when Error is passed), and `meta`.
  - Daily file rotation: writes to `logs/app.log` and automatically rotates to `logs/app-YYYY-MM-DD.log` when the date rolls over.
  - Provides `readRecentErrorLogs(limit = 20)` to inspect the last 20 error entries across active and rotated daily logs.
  - Replaced raw `console.error` and `console.warn` across core API routes:
    - `POST /api/crawl`: records crawler pipeline failures and typed exceptions.
    - `POST/GET /api/billing/callback`: logs gateway verification failures, amount tampering/mismatches, and gateway connection errors.
    - `POST /api/auth/otp`: records SMS dispatch failures and auth exceptions.
    - `POST /api/admin/orders/:id/mark-paid`: logs fulfillment exceptions.
    - `POST /api/admin/sites/:id/unpublish` & `PUT /api/sites/:id`: logs disk sync warnings.
- **System Health Endpoint (`GET /api/admin/health`):**
  - Protected behind the Task 7.1 admin guard (`verifyAdminSession` via `ADMIN_PHONES`). Returns 401 for unauthenticated and 403 for non-admin callers.
  - Returns comprehensive diagnostic state in a single call:
    - `database`: reachable flag and live table counts (`users`, `projects`, `orders`, `entitlements`, `leads`, `booking_submissions`, `sessions`, `otp_codes`, `crawl_cache`).
    - `storage`: writable probe test result and storage directory path.
    - `backup`: timestamp of most recent backup (or null).
    - `recentErrors`: array of the last 20 structured error-level log lines.
- **Operational Runbook Updated (`DEPLOY.md`):**
  - Documented production backup schedule with daily cron entry (`0 3 * * *`).
  - Documented restore step-by-step instructions and emergency disaster recovery procedures.

### 10.2 Automated Test Suite
- **1. Shared Logger Tests (`packages/shared/src/log.test.ts`):**
  - `writes structured JSON lines to app.log with required fields`: PASS
  - `rotates daily log when date advances`: PASS
  - `readRecentErrorLogs retrieves the last 20 error entries across active and rotated logs`: PASS
- **2. Backup & Restore Tests (`apps/pwa/src/__tests__/backup-and-health.test.ts`):**
  - `produces a timestamped backup folder with consistent SQLite DB and manifest.json`: PASS (verified non-zero DB size, file counts breakdown, and opened backup DB to verify table records)
  - `retention prunes older backups to configured keep count (BACKUP_KEEP)`: PASS (verified 4 generated backups pruned to 2)
  - `Negative: refuses to restore without explicit --yes flag`: PASS (triggers safety refusal)
  - `Negative: refuses to restore an invalid backup with corrupted or missing manifest`: PASS
  - `restores database and sites cleanly when confirmed with --yes`: PASS (verified live DB mutations undone, sample-shop config restored)
- **3. Admin Health Endpoint Tests (`apps/pwa/src/__tests__/backup-and-health.test.ts`):**
  - `Negative: Unauthenticated request returns 401 Unauthorized`: PASS
  - `Negative: Authenticated non-admin request returns 403 Forbidden`: PASS
  - `Positive: Authenticated admin receives comprehensive system health payload`: PASS (verified `database.reachable`, table counts, `storage.writable`, `backup.lastBackupTimestamp`, and `recentErrors` array)
