# PWACreatWeb Integration Map (Task 1.2)

> **Purpose:** Reconcile the standalone client-side frontend (`apps/pwacreat-web`) with the monorepo backend (`apps/pwa`, `apps/renderer`, `packages/*`, `workers/gemini-proxy`) based on `AUDIT.md` and direct inspection of `apps/pwacreat-web/src/`.

---

## 1. Screen-by-Screen Mapping

| # | Screen / Flow | Frontend Source | Current Frontend Behavior (Local / Sample) | Current Backend Support | Missing / Gap |
|---|---|---|---|---|---|
| 1 | **Start (Handle Entry)** | `apps/pwacreat-web/src/components/StartScreen.tsx`, `App.tsx` (`handleStartBuilding`) | Validates handle client-side (`cleanHandle`, `isValidInstagramHandle`), offers `@cafe_nemooneh` sample chip, mutates in-memory React state (`site-${handle}`, `*.pwacreat.ir`), and transitions to `building`. | None called by `pwacreat-web`. (`apps/pwa` has `POST /api/crawl` which accepts `{ handle, tier?, vertical? }`). | Frontend does not call `POST /api/crawl`; no pre-flight handle/cache check (`crawl_cache`) or vertical selection. |
| 2 | **Building Progress** | `apps/pwacreat-web/src/components/BuildingScreen.tsx` | **100% simulated** with 3 `setTimeout` timers (`1600ms` steps, `15% -> 55% -> 88% -> 100%`) and static step labels. No network call. | `apps/pwa` `POST /api/crawl` runs `InstagramCrawlPipeline` + `InstasiteAiClient({ isMockMode: true })` synchronously in one blocking HTTP request. `SessionScraperLayer` and `ReelExtractorLayer` are mocked. | Async job/progress streaming (`SSE` or polling endpoint) to drive the 3 real steps; real Instagram scraping (`FastProbe`, `SessionScraper`, `ReelExtractor`); real Gemini proxy call (`isMockMode: false`). |
| 3 | **Live Preview** | `apps/pwacreat-web/src/components/LivePreviewScreen.tsx` | Renders `SitePreviewContent` in a 375px mobile frame or desktop browser mockup using React `siteData` state (seeded with `CANONICAL_SAMPLE_DATA`). | `apps/pwa` `GET /api/projects/[id]` returns `SiteProjectConfig` from in-memory `ProjectStore` (not called by `pwacreat-web`). | `pwacreat-web` needs to load the generated project from backend (`GET /api/sites/:id` / `GET /api/projects/:id`) and render real WebP assets served over HTTP instead of `"تصویر وب‌پکت"` placeholders. |
| 4 | **Studio** | `apps/pwacreat-web/src/components/StudioScreen.tsx` | 3-column editor: 3 templates (`editorial`, `minimal`, `catalog`), 4 palettes (`STUDIO_PALETTES`: `#0E7A5F`, `#BA1A1A`, `#814400`, `#0F2B38`), 4 section toggles (`hero`, `menu`, `contact`, `about`), and live `title`/`bio` inputs. Saves to `db.sites.put()` (Dexie IndexedDB). | `apps/pwa` `PUT /api/projects/[id]` (in-memory save) and `POST /api/ai/edit` (mocked AI edit with 3-credit quota check). | Sync Studio edits to backend (`PATCH /api/sites/:id` / `PUT /api/projects/:id`) backed by SQLite; wire AI style/structure edit controls to `POST /api/ai/edit` (real Gemini proxy); reconcile template IDs, palette IDs, and section keys. |
| 5 | **Publish** | `apps/pwacreat-web/src/components/PublishScreen.tsx`, `App.tsx` (`handleConfirmPublish`) | Tabs for free subdomain (`https://${siteData.domain}`, `*.pwacreat.ir`) and custom domain form (local `domainRegistered` boolean only). Confirming writes `siteData` to Dexie `db.sites.put(siteData)`. | `apps/pwa` `publish/[projectId]` mutates `publish.status = 'live'` via `PUT /api/projects/[id]` (in-memory) and logs a `subdomain_publish` lead via `POST /api/leads`. | Real publish endpoint (`POST /api/sites/:id/publish`) persisting `status = 'live'`, subdomain uniqueness check, custom domain registration + `POST /api/leads` (`custom_domain`), and owner phone/consent capture. |
| 6 | **Publish Success** | `apps/pwacreat-web/src/components/PublishSuccessScreen.tsx` | Displays `https://${siteData.domain}`, copy/share actions, and generates a live client-side QR code via `qrcode` (`QRCode.toDataURL`). `"مشاهده زنده وب‌سایت"` just switches back to internal `preview` step. | `apps/pwa/src/app/done/[projectId]/page.tsx` renders `https://${config.publish.subdomain}.appwebino.ir` with a `[QR CODE]` text placeholder. | Unify domain (`*.pwacreat.ir` vs `*.appwebino.ir`) so `"مشاهده زنده وب‌سایت"` opens the real live URL served by `apps/renderer`. |
| 7 | **My Sites** | `apps/pwacreat-web/src/components/MySitesScreen.tsx`, `lib/db.ts` | Reads/clears/restores sites exclusively from IndexedDB (`PwaCreatWebDB.sites` via Dexie), seeded on startup with `CANONICAL_SAMPLE_DATA` (`cafe_nemooneh`). | **None.** `apps/pwa` has no `GET /api/sites` list endpoint, no `DELETE /api/sites/:id`, and no user/session scoping. | Persistent `GET /api/sites` (filtered by user/session), `DELETE /api/sites/:id`, and auth/session scoping so sites survive across devices and browsers. |
| 8 | **Site Rendering (Public Output)** | `apps/pwacreat-web/src/components/SitePreviewContent.tsx` (in-app preview only) | Renders `SiteData` with `formatToman(item.price)`, 4 sections (`hero`, `about`, `menu`, `contact`), `"تصویر وب‌پکت"` placeholder boxes, and `pwacreatWeb` footer. | `apps/renderer` (`middleware.ts` extracts `x-instasite-subdomain`, `page.tsx` renders `<SiteRenderer />` from `@instasite/site-templates`), **but `page.tsx` ignores the subdomain and always renders hardcoded `fallbackConfig` (`doctor.jabbari`)**. | Wire `apps/renderer` `page.tsx` and `sitemap.ts` to look up the live site by `subdomain` or `customDomain` from the shared SQLite DB; serve real `/storage/sites/{handle}/assets/*.webp` media over HTTP; reconcile `SitePreviewContent` vs `@instasite/site-templates` `SiteRenderer`. |

---

## 2. Data Contract Decision (`SiteData` vs `SiteProjectConfig`)

### Decision
Adopt **`SiteProjectConfig` (`packages/shared/src/types.ts`) as the ONE canonical schema** (bumped to v2 with backwards-compatible optional fields for catalog pricing/badges), because it is already shared across `@instasite/shared`, `@instasite/ai-engine`, `@instasite/site-templates`, `apps/pwa`, and `apps/renderer`.

**Which side changes:**
* **Backend (`packages/shared/src/types.ts` + `SiteProjectConfigSchema`):** Extend `SiteServiceItem` with optional `price?: number | null`, `category?: string`, and `badge?: string`, and add `updatedAt?: string` / `isSample?: boolean` metadata so `pwacreat-web` catalog/menu verticals (e.g., cafes, retail) are supported without breaking service verticals (clinics, dental).
* **Frontend (`apps/pwacreat-web`):** Migrate away from `SiteData` (`canonicalData.ts`) to `SiteProjectConfig` (or use a thin, typed adapter `siteProjectToViewModel` during transition, then remove `SiteData` once Dexie is replaced by API persistence).

### Complete Field-by-Field Reconciliation

| Concept | Frontend (`SiteData`) | Backend (`SiteProjectConfig`) | Mismatch & Resolution (Which Side Changes) |
|---|---|---|---|
| **Primary ID** | `id: string` | `projectId: string` | **Frontend changes:** map `projectId` as primary identifier (DB `projects.id` = `projectId`). |
| **Handle** | `handle: string` | `business.handle: string` | **Frontend changes:** read/write `business.handle`. |
| **Business Name** | `title: string` | `business.name: string` | **Frontend changes:** read/write `business.name`. |
| **Bio / Tagline** | `bio: string` | `business.tagline: string` (+ `brandTone`, `vertical`) | **Frontend changes:** read/write `business.tagline`; backend defaults `vertical` (e.g. `cafe-restaurant`). |
| **Domain / Subdomain** | `domain: string` (`*.pwacreat.ir`, e.g. `cafe-nemooneh.pwacreat.ir`) | `publish.subdomain: string` (bare slug, rendered as `*.appwebino.ir` in `apps/pwa` & `apps/renderer`) + `publish.customDomain: string \| null` + `publish.mode` | **Domain decision required; Backend/Infra + Frontend align:** Pick ONE canonical base domain (`pwacreat.ir` or `appwebino.ir`) via `NEXT_PUBLIC_BASE_DOMAIN` / `BASE_DOMAIN` env var. Store bare slug in `publish.subdomain` and full custom domain in `publish.customDomain`; **Frontend changes** from storing a full `domain` string to `publish.subdomain` + `publish.customDomain` + `publish.mode`. |
| **Address** | `address: string` (single string) | `business.addresses: SiteAddressItem[]` (`{ branch, text }[]`) | **Frontend changes:** read/edit `business.addresses[0].text` (and support multiple branches). |
| **Phone / Contact** | `phone: string` (single string) | `business.phones: string[]`, `business.whatsapp: string \| null`, `business.socials` | **Frontend changes:** read/edit `business.phones[0]` (and expose `whatsapp` / `socials.instagram`). |
| **Theme / Palette** | `themeColor: string` (`#0E7A5F`, `#BA1A1A`, `#814400`, `#0F2B38`) + `paletteKey: 'emerald' \| 'crimson' \| 'ochre' \| 'navy'` | `design.paletteId: string` + `design.tokens` (`--color-primary`, `--color-secondary`, `--color-bg`, `--color-surface`, `--color-text`) from 6 palettes in `@instasite/design-system` | **Both align:** Add/map the 4 `STUDIO_PALETTES` into `@instasite/design-system` (`PRESET_PALETTES`) or map `emerald -> emerald-cream`, `navy -> navy-silver`, etc. **Frontend changes** to store `design.paletteId` + `design.tokens`. |
| **Template ID** | Local state `'editorial' \| 'minimal' \| 'catalog'` in `StudioScreen.tsx` (not persisted in `SiteData`) | `design.template: 'classic' \| 'modern' \| 'minimal' \| 'custom'` (+ `design.customLayoutSpec`) | **Frontend changes:** map `'editorial' -> 'classic'`, `'minimal' -> 'minimal'`, `'catalog' -> 'modern'` and persist in `design.template`. |
| **Catalog / Services & Prices** | `items: CatalogItem[]` (`{ id, title, description, price: number, category: string, badge?: string }`) — `SitePreviewContent` renders `formatToman(item.price)` | `business.services: SiteServiceItem[]` (`{ id, title, description, image: string }`) — **no `price`, `category`, or `badge`**; `SPEC.md` prohibits prices | **Backend changes (`packages/shared` + `ai-engine` + `site-templates`):** Add optional `price?: number \| null`, `category?: string`, `badge?: string` to `SiteServiceItem` (used when `vertical` is `cafe-restaurant` or `retail-shop`; omitted/null for clinics/services). **Frontend changes** to read `business.services` and only render price when `item.price != null`. |
| **Media Assets** | None (renders `"تصویر وب‌پکت"` placeholder box) | `business.logo: string`, `business.heroImage: string`, `business.gallery: string[]`, `services[i].image: string` | **Frontend changes:** render `logo`, `heroImage`, `gallery`, and `services[i].image` from HTTP asset URLs. |
| **Sections Visibility** | Local state `VisibleSections` (`hero`, `menu`, `contact`, `about`) in `StudioScreen.tsx` (not persisted in `SiteData`) | `sectionsOrder: SectionConfig[]` (8 keys: `hero`, `services`, `gallery`, `steps`, `testimonials`, `faq`, `booking`, `contact`) | **Frontend changes:** map `menu -> services`, `about -> faq/testimonials` or bind directly to `sectionsOrder` and persist it. |
| **FAQ / Testimonials** | None | `business.faqs: SiteFaqItem[]` | **Frontend changes:** optionally display/edit `faqs` via `SiteRenderer` or `SitePreviewContent`. |
| **Publish & Studio Meta** | `isSample: boolean`, `createdAt: string` | `tier`, `studioMeta` (`aiEditsUsed`, `aiEditsLimit`, `showAppwebinoBadge`), `publish` (`ownerPhone`, `consentAcceptedAt`, `status`) | **Backend changes:** include `createdAt` / `updatedAt` / `isSample?` in API response. **Frontend changes:** adopt `tier`, `studioMeta`, and `publish.status`. |

---

## 3. Gap List Ordered by Dependency

1. **Gap 1: Real Instagram Crawl & Media Extraction** *(Closes in: **Phase 2 — Crawl**)*
   * **Missing:** Replace mocked `SessionScraperLayer` and `ReelExtractorLayer` (`packages/crawler`) with real Instagram profile/post/reel extraction; fix `FastProbeLayer` fallback; download real post/reel images into `MediaOptimizer` instead of generating SVG placeholders; wire `crawl_cache` table (`packages/shared/src/db/schema.ts`) to avoid redundant scrapes.
   * **Depends on:** Nothing (root data source).

2. **Gap 2: Persistent Database Wiring (SQLite + Drizzle)** *(Closes in: **Phase 3 — Engine**)*
   * **Missing:** Install/wire a SQLite driver (`better-sqlite3` or `libsql`) to the existing Drizzle schema (`projects`, `crawl_cache`, `leads`, `booking_submissions` in `packages/shared/src/db/schema.ts`), replacing the volatile in-memory `ProjectStore` in `apps/pwa/src/lib/store.ts`.
   * **Depends on:** Nothing (required before Engine, Publish, and Accounts can persist state).

3. **Gap 3: Real AI Engine & Async Progress Streaming** *(Closes in: **Phase 3 — Engine**)*
   * **Missing:** Remove hardcoded `isMockMode: true` in `apps/pwa/src/app/api/crawl/route.ts` and `apps/pwa/src/app/api/ai/edit/route.ts`; configure `GEMINI_PROXY_URL` + `INTERNAL_SECRET` to call `workers/gemini-proxy`; expose an async job/SSE or polling endpoint so `BuildingScreen.tsx` displays real step-by-step progress instead of `setTimeout` simulations; update `InstasiteAiClient` output to match canonical `SiteProjectConfig` v2.
   * **Depends on:** Gap 1 (real crawl data) & Gap 2 (persistent DB).

4. **Gap 4: HTTP Media Serving for `/storage/sites/{handle}/assets/*`** *(Closes in: **Phase 2 — Crawl** & **Phase 3 — Engine**)*
   * **Missing:** `MediaOptimizer` writes WebP files to `${cwd}/storage/sites/{handle}/assets/`, but neither `apps/pwa` nor `apps/renderer` serves them over HTTP. Add a static/streaming route (`GET /storage/sites/[handle]/assets/[file]` or `/api/media/...`) with proper `Cache-Control` and `Content-Type: image/webp` headers, and share the `storage-data` volume between `pwa` and `renderer`.
   * **Depends on:** Gap 1 (real media written to disk).

5. **Gap 5: Standalone API / CORS Gateway (`@instasite/api` or `apps/pwa` CORS)** *(Closes in: **Phase 3 — Engine** / **Phase 4 — Publish**)*
   * **Missing:** Root `package.json` references `"dev:api": "pnpm --filter @instasite/api dev"`, which does not exist, and `apps/pwa` API routes lack CORS headers. Either create `@instasite/api` or add CORS + unified API prefix on `apps/pwa` (or proxy `/api/*` in `apps/pwacreat-web/vite.config.ts`) so the Vite SPA can call backend endpoints.
   * **Depends on:** Gap 2 & Gap 3.

6. **Gap 6: Multi-Tenant Subdomain & Custom Domain Publishing** *(Closes in: **Phase 4 — Publish**)*
   * **Missing:** Wire `apps/renderer/src/app/page.tsx` and `sitemap.ts` to read `x-instasite-subdomain` (and custom `Host` headers) and query the persistent `projects` table instead of rendering hardcoded `fallbackConfig` (`doctor.jabbari`). Add `POST /api/sites/:id/publish` to validate subdomain availability, set `status = 'live'`, record `custom_domain` leads, and unify `*.pwacreat.ir` vs `*.appwebino.ir`.
   * **Depends on:** Gap 2 (persistent DB), Gap 3 (generated configs), & Gap 4 (HTTP media serving).

7. **Gap 7: `/api/sites` CRUD, User/Session Scoping & Auth** *(Closes in: **Phase 5 — Accounts**)*
   * **Missing:** Add `GET /api/sites` (list user's sites) and `DELETE /api/sites/:id` to replace `MySitesScreen.tsx`'s Dexie IndexedDB storage; add lightweight auth/session (e.g., phone OTP / anonymous session token upgraded on publish) and `ownerId` / `sessionId` column on `projects` so users only see and edit their own sites.
   * **Depends on:** Gap 2 (persistent DB) & Gap 5 (API gateway/CORS).

---

## 4. API Surface to Build

> All endpoints should be served with CORS enabled (or proxied via Vite in dev) and speak canonical `SiteProjectConfig` JSON.

| Method | Path | Status | Request | Response | Used By (Screen) |
|---|---|---|---|---|---|
| `POST` | `/api/crawl` | **exists-but-mocked** | `{ handle: string, tier?: 'fast' \| 'custom', vertical?: BusinessVertical }` | `{ success: true, jobId: string, projectId: string, config?: SiteProjectConfig }` (switch to async job or return `jobId`) | Start (`StartScreen`) |
| `GET` | `/api/crawl/:jobId/stream` | **to-build** | Path param `jobId` (SSE or polling `GET /api/crawl/:jobId`) | SSE events: `{ step: 1\|2\|3, progress: number, status: 'running'\|'done'\|'error', projectId?, config? }` | Building (`BuildingScreen`) |
| `GET` | `/api/sites` | **exists** *(SQLite)* | Authenticated (`Authorization: Bearer` or cookie) | `{ sites: SiteProjectConfig[] }` (ordered by `updatedAt` desc) | My Sites (`MySitesScreen`) |
| `GET` | `/api/projects/:id` (alias `/api/sites/:id`) | **exists** *(SQLite)* | Path param `id` (`projectId` or `handle`) | `SiteProjectConfig` (`404` if not found) | Live Preview, Studio |
| `PUT` | `/api/projects/:id` (or `PATCH /api/sites/:id`) | **exists** *(SQLite)* | `Partial<SiteProjectConfig>` or full `SiteProjectConfig` | `{ success: true, config: SiteProjectConfig }` | Studio (`StudioScreen`) |
| `DELETE` | `/api/sites/:id` | **exists** *(SQLite)* | Path param `id` (`projectId`), Authenticated | `{ success: true }` | My Sites (`MySitesScreen`) |
| `POST` | `/api/ai/edit` | **exists-but-mocked** | `{ projectId: string, instruction: string, type: 'style' \| 'structure' }` | `{ success: true, config: SiteProjectConfig, remainingCredits: number }` (`403` `{ quotaExceeded: true }` when limit reached) | Studio (`StudioScreen`) |
| `POST` | `/api/sites/:id/publish` | **to-build** | `{ mode: 'subdomain' \| 'custom-domain', subdomain?: string, customDomain?: string \| null, ownerPhone?: string, consentAcceptedAt?: string }` | `{ success: true, liveUrl: string, config: SiteProjectConfig }` (`409` if subdomain taken) | Publish (`PublishScreen`) |
| `GET` | `/storage/sites/:handle/assets/:filename` | **to-build** | Path params `handle`, `filename` (e.g. `logo.webp`, `hero.webp`) | Binary `image/webp` stream (`200`) or `404` | Live Preview, Studio, Public Site (`apps/renderer`) |
| `POST` / `GET` | `/api/leads` | **exists** *(SQLite)* | `POST`: `{ projectId, handle, ownerName?, ownerPhone, requestedAction, desiredDomain?, notes? }` | `POST`: `{ success: true, lead: LeadDbRecord }` / `GET`: `{ leads: LeadDbRecord[] }` | Publish (`custom_domain`), AI quota (`quota_exceeded`) |
| `POST` / `GET` | `/api/bookings` | **exists** *(SQLite)* | `POST`: `{ projectId, customerName, customerPhone, selectedService, preferredTime }` | `POST`: `{ success: true, booking }` / `GET`: `{ bookings }` | Public Site (`apps/renderer` booking form) |
| `POST` / `GET` | `/api/auth/otp` & `/api/auth/session` | **exists** *(SQLite)* | `POST /api/auth/otp`: `{ phone, code? }`, `GET /api/auth/session` | `{ success: true, token?, user?: { id, phone } }` / `{ authenticated: boolean }` | My Sites, Publish (Phase 5) |
