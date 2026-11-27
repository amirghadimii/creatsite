import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  phone: text('phone').notNull().unique(), // Normalized 09xxxxxxxxx
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const sessions = sqliteTable('sessions', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: text('expires_at').notNull(),
  createdAt: text('created_at').notNull(),
});

export const otpCodes = sqliteTable('otp_codes', {
  id: text('id').primaryKey(),
  phone: text('phone').notNull(),
  codeHash: text('code_hash').notNull(), // 6 digits hashed at rest
  expiresAt: text('expires_at').notNull(),
  attempts: integer('attempts').notNull().default(0),
  consumedAt: text('consumed_at'),
  createdAt: text('created_at').notNull(),
});

export const projects = sqliteTable('projects', {
  id: text('id').primaryKey(),
  handle: text('handle').notNull(),
  subdomain: text('subdomain').notNull().unique(),
  customDomain: text('custom_domain'),
  tier: text('tier').$type<'fast' | 'custom'>().notNull().default('fast'),
  configJson: text('config_json').notNull(),
  status: text('status').$type<'draft' | 'live'>().notNull().default('draft'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  ownerUserId: text('owner_user_id'),
});

export const crawlCache = sqliteTable('crawl_cache', {
  handle: text('handle').primaryKey(),
  rawDataJson: text('raw_data_json').notNull(),
  assetsManifestJson: text('assets_manifest_json').notNull(),
  expiresAt: text('expires_at').notNull(),
});

export const leads = sqliteTable('leads', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull(),
  handle: text('handle').notNull(),
  ownerName: text('owner_name'),
  ownerPhone: text('owner_phone').notNull(),
  requestedAction: text('requested_action').$type<
    'subdomain_publish' | 'custom_domain' | 'high_tier_design' | 'seo_indexing' | 'quota_exceeded' | 'badge_removal'
  >().notNull(),
  desiredDomain: text('desired_domain'),
  temperature: text('temperature').$type<'cold' | 'warm' | 'hot'>().notNull().default('warm'),
  notes: text('notes'),
  createdAt: text('created_at').notNull(),
});

export const bookingSubmissions = sqliteTable('booking_submissions', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull(),
  customerName: text('customer_name').notNull(),
  customerPhone: text('customer_phone').notNull(),
  selectedService: text('selected_service').notNull(),
  preferredTime: text('preferred_time').notNull(),
  createdAt: text('created_at').notNull(),
});

export const orders = sqliteTable('orders', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id),
  projectId: text('project_id').notNull().references(() => projects.id),
  planId: text('plan_id').notNull(),
  amountToman: integer('amount_toman').notNull(),
  status: text('status').$type<'pending_payment' | 'paid' | 'failed' | 'expired'>().notNull().default('pending_payment'),
  gateway: text('gateway'),
  gatewayAuthority: text('gateway_authority'),
  gatewayRefId: text('gateway_ref_id'),
  errorMessage: text('error_message'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  paidAt: text('paid_at'),
  expiresAt: text('expires_at'),
});

export const entitlements = sqliteTable('entitlements', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id),
  projectId: text('project_id').notNull().references(() => projects.id),
  planId: text('plan_id').notNull(),
  orderId: text('order_id').notNull().references(() => orders.id),
  status: text('status').$type<'active' | 'cancelled' | 'expired'>().notNull().default('active'),
  featuresJson: text('features_json').notNull(),
  startsAt: text('starts_at').notNull(),
  expiresAt: text('expires_at'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

