import { z } from 'zod';

export type GenerationTier = 'fast' | 'custom';
export type TemplateType = 'classic' | 'modern' | 'minimal' | 'custom';
export type LeadTemperature = 'cold' | 'warm' | 'hot';
export type BusinessVertical =
  | 'beauty-clinic'
  | 'dental'
  | 'pharmacy'
  | 'retail-shop'
  | 'cafe-restaurant'
  | 'technical-service'
  | 'academy'
  | 'corporate';

export interface SiteServiceItem {
  id: string;
  title: string;
  description: string;
  image: string; // مسیر لوکال WebP: /storage/sites/{handle}/assets/...
  price?: number | null;
  category?: string;
  badge?: string;
}

export interface SiteAddressItem {
  branch: string;
  text: string;
}

export interface SiteFaqItem {
  question: string;
  answer: string;
}

export type CustomDomainStatus = 'not_set' | 'pending_dns' | 'connected' | 'ssl_active';

export interface CustomDomainDnsRecord {
  type: 'CNAME' | 'A';
  host: string;
  target: string;
  ttl?: number;
}

export interface CustomDomainConfig {
  domain: string | null;
  status: CustomDomainStatus;
  requestedAt?: string | null;
  lastCheckedAt?: string | null;
  dnsRecordsShown?: CustomDomainDnsRecord[];
}

export interface SectionConfig {
  key: 'hero' | 'services' | 'gallery' | 'steps' | 'testimonials' | 'faq' | 'booking' | 'contact';
  enabled: boolean;
  label?: string;
}

export interface SiteProjectConfig {
  projectId: string;
  ownerUserId?: string | null;
  tier: GenerationTier;
  createdAt?: string;
  updatedAt?: string;
  isSample?: boolean;
  customDomain?: CustomDomainConfig;
  business: {
    handle: string;
    vertical: BusinessVertical;
    name: string;
    tagline: string;
    about?: string;
    brandTone: string;
    logo: string;       // مسیر لوکال: /storage/sites/{handle}/assets/logo.webp
    heroImage: string;  // مسیر لوکال: /storage/sites/{handle}/assets/hero.webp
    phones: string[];
    whatsapp: string | null;
    socials: {
      instagram: string;
      telegram?: string | null;
    };
    addresses: SiteAddressItem[];
    services: SiteServiceItem[];
    gallery: string[];  // ترکیب بهترین عکسهای پستها و فریمهای شفاف ریلز
    faqs: SiteFaqItem[];
  };
  design: {
    template: TemplateType;
    paletteId: string;
    tokens: {
      '--color-primary': string;
      '--color-secondary': string;
      '--color-bg': string;
      '--color-surface': string;
      '--color-text': string;
    };
    // فقط در حالت tier === 'custom' توسط gemini-3.8-flash (HIGH) پر میشود
    customLayoutSpec?: {
      heroVariant: 'split-arch' | 'editorial-overlay' | 'floating-cards' | 'minimal-grid';
      servicesVariant: 'bento-grid' | 'horizontal-cards' | 'alternating-rows';
      galleryVariant: 'masonry' | 'carousel-focus' | 'uniform-frame';
      customCssRules?: string;
    } | null;
  };
  sectionsOrder: SectionConfig[];
  studioMeta: {
    aiEditsUsed: number;
    aiEditsLimit: number; // پیشفرض در پلن رایگان: 3
    showAppwebinoBadge: boolean; // در پلن رایگان همیشه true و قفل است
  };
  publish: {
    mode: 'subdomain' | 'custom-domain';
    subdomain: string;
    customDomain: string | null;
    customDomainConfig?: CustomDomainConfig;
    ownerPhone: string | null;
    consentAcceptedAt: string | null;
    status: 'draft' | 'live';
    publishedAt?: string | null;
    publicUrl?: string | null;
  };
}

// Zod Schema for SiteProjectConfig validation
export const SiteServiceItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  image: z.string(),
  price: z.number().nullable().optional(),
  category: z.string().optional(),
  badge: z.string().optional(),
});

export const SiteAddressItemSchema = z.object({
  branch: z.string(),
  text: z.string(),
});

export const SiteFaqItemSchema = z.object({
  question: z.string(),
  answer: z.string(),
});

export const SectionConfigSchema = z.object({
  key: z.enum([
    'hero',
    'services',
    'gallery',
    'steps',
    'testimonials',
    'faq',
    'booking',
    'contact',
  ]),
  enabled: z.boolean(),
  label: z.string().optional(),
});

export const CustomDomainStatusSchema = z.enum([
  'not_set',
  'pending_dns',
  'connected',
  'ssl_active',
]);

export const CustomDomainDnsRecordSchema = z.object({
  type: z.enum(['CNAME', 'A']),
  host: z.string(),
  target: z.string(),
  ttl: z.number().optional(),
});

export const CustomDomainConfigSchema = z.object({
  domain: z.string().nullable(),
  status: CustomDomainStatusSchema,
  requestedAt: z.string().nullable().optional(),
  lastCheckedAt: z.string().nullable().optional(),
  dnsRecordsShown: z.array(CustomDomainDnsRecordSchema).optional(),
});

export const SiteProjectConfigSchema = z.object({
  projectId: z.string(),
  ownerUserId: z.string().nullable().optional(),
  tier: z.enum(['fast', 'custom']),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
  isSample: z.boolean().optional(),
  customDomain: CustomDomainConfigSchema.optional(),
  business: z.object({
    handle: z.string(),
    vertical: z.enum([
      'beauty-clinic',
      'dental',
      'pharmacy',
      'retail-shop',
      'cafe-restaurant',
      'technical-service',
      'academy',
      'corporate',
    ]),
    name: z.string(),
    tagline: z.string(),
    about: z.string().optional(),
    brandTone: z.string(),
    logo: z.string(),
    heroImage: z.string(),
    phones: z.array(z.string()),
    whatsapp: z.string().nullable(),
    socials: z.object({
      instagram: z.string(),
      telegram: z.string().nullable().optional(),
    }),
    addresses: z.array(SiteAddressItemSchema),
    services: z.array(SiteServiceItemSchema),
    gallery: z.array(z.string()),
    faqs: z.array(SiteFaqItemSchema),
  }),
  design: z.object({
    template: z.enum(['classic', 'modern', 'minimal', 'custom']),
    paletteId: z.string(),
    tokens: z.object({
      '--color-primary': z.string(),
      '--color-secondary': z.string(),
      '--color-bg': z.string(),
      '--color-surface': z.string(),
      '--color-text': z.string(),
    }),
    customLayoutSpec: z
      .object({
        heroVariant: z.enum(['split-arch', 'editorial-overlay', 'floating-cards', 'minimal-grid']),
        servicesVariant: z.enum(['bento-grid', 'horizontal-cards', 'alternating-rows']),
        galleryVariant: z.enum(['masonry', 'carousel-focus', 'uniform-frame']),
        customCssRules: z.string().optional(),
      })
      .nullable()
      .optional(),
  }),
  sectionsOrder: z.array(SectionConfigSchema),
  studioMeta: z.object({
    aiEditsUsed: z.number().default(0),
    aiEditsLimit: z.number().default(3),
    showAppwebinoBadge: z.boolean().default(true),
  }),
  publish: z.object({
    mode: z.enum(['subdomain', 'custom-domain']),
    subdomain: z.string(),
    customDomain: z.string().nullable(),
    customDomainConfig: CustomDomainConfigSchema.optional(),
    ownerPhone: z.string().nullable(),
    consentAcceptedAt: z.string().nullable(),
    status: z.enum(['draft', 'live']),
    publishedAt: z.string().nullable().optional(),
    publicUrl: z.string().nullable().optional(),
  }),
});

// Database Models
export interface ProjectDbRecord {
  id: string;
  handle: string;
  subdomain: string;
  customDomain: string | null;
  tier: GenerationTier;
  configJson: string; // Serialized SiteProjectConfig
  status: 'draft' | 'live';
  createdAt: string;
  updatedAt: string;
  ownerUserId?: string | null;
}

export interface UserDbRecord {
  id: string;
  phone: string; // Normalized Iranian mobile: 09xxxxxxxxx
  createdAt: string;
  updatedAt: string;
}

export interface SessionDbRecord {
  id: string;
  userId: string;
  tokenHash: string; // SHA-256 hashed session token
  expiresAt: string;
  createdAt: string;
}

export interface OtpCodeDbRecord {
  id: string;
  phone: string;
  codeHash: string; // SHA-256 hashed 6-digit code
  expiresAt: string;
  attempts: number;
  consumedAt: string | null;
  createdAt: string;
}

export interface CrawlCacheDbRecord {
  handle: string;
  rawDataJson: string;
  assetsManifestJson: string;
  expiresAt: string;
}

export interface LeadDbRecord {
  id: string;
  projectId: string;
  handle: string;
  ownerName: string | null;
  ownerPhone: string;
  requestedAction: 'subdomain_publish' | 'custom_domain' | 'high_tier_design' | 'seo_indexing' | 'quota_exceeded' | 'badge_removal';
  desiredDomain: string | null;
  temperature: LeadTemperature;
  notes: string | null;
  createdAt: string;
}

export interface BookingSubmissionDbRecord {
  id: string;
  projectId: string;
  customerName: string;
  customerPhone: string;
  selectedService: string;
  preferredTime: string;
  createdAt: string;
}

// Billing & Plans Models (Task 5.3)
export type OrderStatus = 'pending_payment' | 'paid' | 'failed' | 'expired';
export type EntitlementStatus = 'active' | 'cancelled' | 'expired';

export interface PlanLimits {
  customDomainAllowed: boolean;
  maxSites: number;
  badgeRemoval: boolean;
  prioritySupport?: boolean;
  customDesign?: boolean;
}

export interface PlanDefinition {
  id: string;
  name: string;
  description: string;
  features: string[];
  limits: PlanLimits;
  priceToman: number | null; // Loaded ONLY from config; null if unconfigured
  purchasable: boolean;      // true ONLY when priceToman is a valid positive number
  reasonNotPurchasable?: string;
}

export interface OrderDbRecord {
  id: string;
  userId: string;
  projectId: string; // Site ID
  planId: string;
  amountToman: number; // Locked in from config at order creation time
  status: OrderStatus;
  gateway: string | null;
  gatewayAuthority: string | null;
  gatewayRefId: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
  paidAt: string | null;
  expiresAt: string | null;
}

export interface EntitlementDbRecord {
  id: string;
  userId: string;
  projectId: string; // Site ID
  planId: string;
  orderId: string; // Activated ONLY by verified payment
  status: EntitlementStatus;
  featuresJson: string; // Serialized PlanLimits snapshot
  startsAt: string;
  expiresAt: string | null; // null for lifetime or ISO date
  createdAt: string;
  updatedAt: string;
}

// Admin Panel Models & Stats (Task 7.1)
export interface AdminOverviewStats {
  users: { total: number };
  sites: { total: number; live: number; draft: number };
  orders: {
    total: number;
    pending_payment: number;
    paid: number;
    failed: number;
    expired: number;
  };
  activeEntitlements: { total: number };
  revenue: { totalToman: number };
}

export interface AdminUserItem {
  id: string;
  phone: string;
  createdAt: string;
  updatedAt: string;
  siteCount: number;
}

export interface AdminSiteItem {
  id: string;
  handle: string;
  subdomain: string;
  customDomain: string | null;
  tier: string;
  status: 'draft' | 'live';
  createdAt: string;
  updatedAt: string;
  ownerUserId: string | null;
  ownerPhone: string | null;
}

export interface AdminOrderItem {
  id: string;
  userId: string;
  userPhone: string | null;
  projectId: string;
  projectHandle: string | null;
  planId: string;
  amountToman: number;
  status: OrderStatus;
  gateway: string | null;
  gatewayAuthority: string | null;
  gatewayRefId: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
  paidAt: string | null;
  expiresAt: string | null;
}

export interface PaginatedResult<T> {
  items: T[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

