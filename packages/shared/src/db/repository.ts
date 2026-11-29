import fs from 'node:fs';
import path from 'node:path';
import {
  SiteProjectConfig,
  ProjectDbRecord,
  UserDbRecord,
  SessionDbRecord,
  OtpCodeDbRecord,
  LeadDbRecord,
  BookingSubmissionDbRecord,
  OrderDbRecord,
  EntitlementDbRecord,
  OrderStatus,
  AdminOverviewStats,
  AdminUserItem,
  AdminSiteItem,
  AdminOrderItem,
  PaginatedResult,
} from '../types.js';
import { getRawSqlite } from './connection.js';
import { hashOtpCode, generateSessionToken, hashSessionToken } from '../auth/crypto.js';
import Database from 'better-sqlite3';

export interface IRepository {
  // Projects
  saveProject(config: SiteProjectConfig, ownerUserId?: string | null): void;
  getProject(idOrHandleOrSubdomain: string): SiteProjectConfig | null;
  getProjectRecord(idOrHandleOrSubdomain: string): ProjectDbRecord | null;
  listProjects(filter?: { ownerUserId?: string; status?: 'draft' | 'live' }): SiteProjectConfig[];
  linkProjectToOwner(idOrHandleOrSubdomain: string, ownerUserId: string): SiteProjectConfig | null;
  deleteProject(projectId: string, ownerUserId?: string): boolean;

  // Users
  findOrCreateUserByPhone(phone: string): UserDbRecord;
  getUserById(id: string): UserDbRecord | null;
  getUserByPhone(phone: string): UserDbRecord | null;

  // Sessions
  createSession(userId: string, ttlMs?: number): { session: SessionDbRecord; rawToken: string };
  validateSession(rawToken: string): { session: SessionDbRecord; user: UserDbRecord } | null;
  deleteSession(rawToken: string): boolean;

  // OTP
  createOtp(phone: string, code: string, ttlMs?: number): OtpCodeDbRecord;
  getLatestActiveOtp(phone: string): OtpCodeDbRecord | null;
  incrementOtpAttempts(otpId: string): number;
  markOtpConsumed(otpId: string): void;
  isOtpRateLimited(phone: string, windowSeconds?: number): boolean;

  // Leads & Bookings
  addLead(lead: Omit<LeadDbRecord, 'id' | 'createdAt'>): LeadDbRecord;
  getLeads(filterTemperature?: 'warm' | 'hot'): LeadDbRecord[];
  addBooking(booking: Omit<BookingSubmissionDbRecord, 'id' | 'createdAt'>): BookingSubmissionDbRecord;
  getBookings(): BookingSubmissionDbRecord[];

  // Orders (Task 5.3)
  createOrder(order: Omit<OrderDbRecord, 'createdAt' | 'updatedAt'>): OrderDbRecord;
  getOrderById(orderId: string): OrderDbRecord | null;
  getOrderByAuthority(authority: string): OrderDbRecord | null;
  listOrdersForUser(userId: string): OrderDbRecord[];
  updateOrder(orderId: string, updates: Partial<Omit<OrderDbRecord, 'id' | 'createdAt'>>): OrderDbRecord | null;

  // Entitlements (Task 5.3)
  createEntitlement(entitlement: Omit<EntitlementDbRecord, 'createdAt' | 'updatedAt'>): EntitlementDbRecord;
  getEntitlementById(entitlementId: string): EntitlementDbRecord | null;
  getActiveEntitlementForProject(projectId: string): EntitlementDbRecord | null;
  getEntitlementByOrderId(orderId: string): EntitlementDbRecord | null;

  // Admin Operations (Task 7.1)
  getAdminOverview(): AdminOverviewStats;
  listAdminUsers(options?: { page?: number; pageSize?: number }): PaginatedResult<AdminUserItem>;
  listAdminSites(options?: { page?: number; pageSize?: number; status?: 'draft' | 'live' | 'all'; handle?: string }): PaginatedResult<AdminSiteItem>;
  listAdminOrders(options?: { page?: number; pageSize?: number; status?: OrderStatus | 'all' }): PaginatedResult<AdminOrderItem>;
}

/**
 * SQLite Implementation of IRepository backed by better-sqlite3 and Drizzle tables.
 * This is the REAL persistent runtime store.
 */
export class SqliteRepository implements IRepository {
  private db: Database.Database;

  constructor(customPath?: string) {
    this.db = getRawSqlite(customPath);
  }

  // Helper to load on-disk crawl config (e.g. storage/sites/appwebino/site-config.json)
  private loadDiskConfig(handle: string): SiteProjectConfig | null {
    try {
      const clean = handle.replace(/^@/, '').toLowerCase().trim();
      if (!/^(?!.*\.\.)[a-z0-9_][a-z0-9._-]{0,62}$/.test(clean)) return null;
      const configuredSites = process.env.STORAGE_DIR;
      const storageDir = process.env.STORAGE_BASE_DIR || path.join(process.cwd(), 'storage');
      let candidate = path.join(configuredSites || path.join(storageDir, 'sites'), clean, 'site-config.json');

      if (!configuredSites && !fs.existsSync(candidate)) {
        // Search workspace root if cwd was a sub-package
        let dir = process.cwd();
        for (let i = 0; i < 4; i++) {
          const tryPath = path.join(dir, 'storage', 'sites', clean, 'site-config.json');
          if (fs.existsSync(tryPath)) {
            candidate = tryPath;
            break;
          }
          const parent = path.dirname(dir);
          if (parent === dir) break;
          dir = parent;
        }
      }

      if (fs.existsSync(candidate)) {
        const raw = fs.readFileSync(candidate, 'utf-8');
        const parsed = JSON.parse(raw);
        const config = (parsed.config || parsed.siteConfig || parsed) as SiteProjectConfig;
        if (config && (config.projectId || config.business?.handle)) {
          if (!config.projectId) {
            config.projectId = `proj_${clean}`;
          }
          return config;
        }
      }
    } catch {
      // not on disk
    }
    return null;
  }

  // --- Projects ---
  saveProject(config: SiteProjectConfig, ownerUserId?: string | null): void {
    const now = new Date().toISOString();
    const handle = config.business?.handle?.toLowerCase() || '';
    const subdomain = config.publish?.subdomain?.toLowerCase() || handle;
    const customDomain = config.publish?.customDomain || null;
    const tier = config.tier || 'fast';
    const status = config.publish?.status || 'draft';
    const finalOwnerId = ownerUserId !== undefined ? ownerUserId : (config.ownerUserId || null);
    const projectId = config.projectId || `proj_${handle}_${Date.now()}`;

    const serialized = JSON.stringify({
      ...config,
      projectId,
      ownerUserId: finalOwnerId,
      updatedAt: now,
    });

    // Check if project exists by id or subdomain
    const existing = this.db.prepare(`
      SELECT id, owner_user_id as ownerUserId FROM projects
      WHERE id = ? OR lower(subdomain) = ?
      LIMIT 1
    `).get(projectId, subdomain) as { id: string; ownerUserId?: string | null } | undefined;

    if (existing) {
      const targetOwner = finalOwnerId !== null && finalOwnerId !== undefined ? finalOwnerId : existing.ownerUserId;
      this.db.prepare(`
        UPDATE projects SET
          handle = @handle,
          subdomain = @subdomain,
          custom_domain = @customDomain,
          tier = @tier,
          config_json = @configJson,
          status = @status,
          updated_at = @updatedAt,
          owner_user_id = @ownerUserId
        WHERE id = @id
      `).run({
        id: existing.id,
        handle,
        subdomain,
        customDomain,
        tier,
        configJson: serialized,
        status,
        updatedAt: now,
        ownerUserId: targetOwner || null,
      });
    } else {
      this.db.prepare(`
        INSERT INTO projects (id, handle, subdomain, custom_domain, tier, config_json, status, created_at, updated_at, owner_user_id)
        VALUES (@id, @handle, @subdomain, @customDomain, @tier, @configJson, @status, @createdAt, @updatedAt, @ownerUserId)
      `).run({
        id: projectId,
        handle,
        subdomain,
        customDomain,
        tier,
        configJson: serialized,
        status,
        createdAt: config.createdAt || now,
        updatedAt: now,
        ownerUserId: finalOwnerId || null,
      });
    }
  }

  getProject(idOrHandleOrSubdomain: string): SiteProjectConfig | null {
    const record = this.getProjectRecord(idOrHandleOrSubdomain);
    if (record) {
      try {
        const config = JSON.parse(record.configJson) as SiteProjectConfig;
        if (record.ownerUserId && !config.ownerUserId) {
          config.ownerUserId = record.ownerUserId;
        }
        return config;
      } catch {
        return null;
      }
    }

    // Disk fallback for crawled sites not yet inserted into DB
    const clean = idOrHandleOrSubdomain.replace(/^@/, '').toLowerCase().trim();
    const diskConfig = this.loadDiskConfig(clean);
    if (diskConfig) {
      // Auto-save to SQLite so it is indexed
      this.saveProject(diskConfig);
      return diskConfig;
    }

    return null;
  }

  getProjectRecord(idOrHandleOrSubdomain: string): ProjectDbRecord | null {
    const clean = idOrHandleOrSubdomain.replace(/^@/, '').toLowerCase().trim();
    const stmt = this.db.prepare(`
      SELECT
        id, handle, subdomain, custom_domain as customDomain,
        tier, config_json as configJson, status, created_at as createdAt,
        updated_at as updatedAt, owner_user_id as ownerUserId
      FROM projects
      WHERE id = ? OR lower(handle) = ? OR lower(subdomain) = ?
      LIMIT 1
    `);

    const row = stmt.get(idOrHandleOrSubdomain, clean, clean) as ProjectDbRecord | undefined;
    return row || null;
  }

  listProjects(filter?: { ownerUserId?: string; status?: 'draft' | 'live' }): SiteProjectConfig[] {
    let sql = `
      SELECT
        id, handle, subdomain, custom_domain as customDomain,
        tier, config_json as configJson, status, created_at as createdAt,
        updated_at as updatedAt, owner_user_id as ownerUserId
      FROM projects
    `;
    const params: any[] = [];
    const conditions: string[] = [];

    if (filter?.ownerUserId) {
      conditions.push('owner_user_id = ?');
      params.push(filter.ownerUserId);
    }
    if (filter?.status) {
      conditions.push('status = ?');
      params.push(filter.status);
    }

    if (conditions.length > 0) {
      sql += ' WHERE ' + conditions.join(' AND ');
    }
    sql += ' ORDER BY updated_at DESC';

    const rows = this.db.prepare(sql).all(...params) as ProjectDbRecord[];
    const list: SiteProjectConfig[] = [];

    for (const row of rows) {
      try {
        const config = JSON.parse(row.configJson) as SiteProjectConfig;
        if (row.ownerUserId) {
          config.ownerUserId = row.ownerUserId;
        }
        list.push(config);
      } catch {
        // skip malformed
      }
    }

    return list;
  }

  linkProjectToOwner(idOrHandleOrSubdomain: string, ownerUserId: string): SiteProjectConfig | null {
    // 1. Ensure project exists in DB (or load from disk if crawled)
    let project = this.getProject(idOrHandleOrSubdomain);
    if (!project) {
      const clean = idOrHandleOrSubdomain.replace(/^@/, '').toLowerCase().trim();
      const diskConfig = this.loadDiskConfig(clean);
      if (diskConfig) {
        project = diskConfig;
      }
    }

    if (!project || (project.ownerUserId && project.ownerUserId !== ownerUserId)) return null;

    project.ownerUserId = ownerUserId;
    const now = new Date().toISOString();
    project.updatedAt = now;

    // Save with explicit owner
    this.saveProject(project, ownerUserId);

    // Also update explicit owner_user_id on matching project row
    const clean = idOrHandleOrSubdomain.replace(/^@/, '').toLowerCase().trim();
    this.db.prepare(`
      UPDATE projects
      SET owner_user_id = ?, updated_at = ?
      WHERE id = ? OR lower(handle) = ? OR lower(subdomain) = ?
    `).run(ownerUserId, now, project.projectId, clean, clean);

    return project;
  }

  deleteProject(projectId: string, ownerUserId?: string): boolean {
    let sql = 'DELETE FROM projects WHERE id = ?';
    const params: any[] = [projectId];
    if (ownerUserId) {
      sql += ' AND owner_user_id = ?';
      params.push(ownerUserId);
    }
    const result = this.db.prepare(sql).run(...params);
    return result.changes > 0;
  }

  // --- Users ---
  findOrCreateUserByPhone(phone: string): UserDbRecord {
    const existing = this.getUserByPhone(phone);
    if (existing) return existing;

    const id = `user_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date().toISOString();

    this.db.prepare(`
      INSERT INTO users (id, phone, created_at, updated_at)
      VALUES (?, ?, ?, ?)
    `).run(id, phone, now, now);

    return { id, phone, createdAt: now, updatedAt: now };
  }

  getUserById(id: string): UserDbRecord | null {
    const row = this.db.prepare(`
      SELECT id, phone, created_at as createdAt, updated_at as updatedAt
      FROM users WHERE id = ?
    `).get(id) as UserDbRecord | undefined;
    return row || null;
  }

  getUserByPhone(phone: string): UserDbRecord | null {
    const row = this.db.prepare(`
      SELECT id, phone, created_at as createdAt, updated_at as updatedAt
      FROM users WHERE phone = ?
    `).get(phone) as UserDbRecord | undefined;
    return row || null;
  }

  // --- Sessions ---
  createSession(userId: string, ttlMs: number = 30 * 24 * 60 * 60 * 1000): { session: SessionDbRecord; rawToken: string } {
    const rawToken = generateSessionToken();
    const tokenHash = hashSessionToken(rawToken);
    const id = `sess_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlMs).toISOString();
    const createdAt = now.toISOString();

    this.db.prepare(`
      INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, userId, tokenHash, expiresAt, createdAt);

    const session: SessionDbRecord = { id, userId, tokenHash, expiresAt, createdAt };
    return { session, rawToken };
  }

  validateSession(rawToken: string): { session: SessionDbRecord; user: UserDbRecord } | null {
    if (!rawToken || rawToken.trim() === '') return null;
    const tokenHash = hashSessionToken(rawToken.trim());
    const now = new Date().toISOString();

    const row = this.db.prepare(`
      SELECT
        s.id as sessionId, s.user_id as userId, s.token_hash as tokenHash,
        s.expires_at as sessionExpiresAt, s.created_at as sessionCreatedAt,
        u.phone as userPhone, u.created_at as userCreatedAt, u.updated_at as userUpdatedAt
      FROM sessions s
      JOIN users u ON s.user_id = u.id
      WHERE s.token_hash = ? AND s.expires_at > ?
      LIMIT 1
    `).get(tokenHash, now) as any;

    if (!row) return null;

    return {
      session: {
        id: row.sessionId,
        userId: row.userId,
        tokenHash: row.tokenHash,
        expiresAt: row.sessionExpiresAt,
        createdAt: row.sessionCreatedAt,
      },
      user: {
        id: row.userId,
        phone: row.userPhone,
        createdAt: row.userCreatedAt,
        updatedAt: row.userUpdatedAt,
      },
    };
  }

  deleteSession(rawToken: string): boolean {
    if (!rawToken) return false;
    const tokenHash = hashSessionToken(rawToken.trim());
    const result = this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return result.changes > 0;
  }

  // --- OTP Codes ---
  createOtp(phone: string, code: string, ttlMs: number = 2 * 60 * 1000): OtpCodeDbRecord {
    const id = `otp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date();
    const createdAt = now.toISOString();
    const expiresAt = new Date(now.getTime() + ttlMs).toISOString();
    const codeHash = hashOtpCode(code, phone);

    this.db.prepare(`
      INSERT INTO otp_codes (id, phone, code_hash, expires_at, attempts, consumed_at, created_at)
      VALUES (?, ?, ?, ?, 0, NULL, ?)
    `).run(id, phone, codeHash, expiresAt, createdAt);

    return {
      id,
      phone,
      codeHash,
      expiresAt,
      attempts: 0,
      consumedAt: null,
      createdAt,
    };
  }

  getLatestActiveOtp(phone: string): OtpCodeDbRecord | null {
    const now = new Date().toISOString();
    const row = this.db.prepare(`
      SELECT
        id, phone, code_hash as codeHash, expires_at as expiresAt,
        attempts, consumed_at as consumedAt, created_at as createdAt
      FROM otp_codes
      WHERE phone = ? AND consumed_at IS NULL AND expires_at > ?
      ORDER BY created_at DESC
      LIMIT 1
    `).get(phone, now) as OtpCodeDbRecord | undefined;

    return row || null;
  }

  incrementOtpAttempts(otpId: string): number {
    this.db.prepare('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?').run(otpId);
    const row = this.db.prepare('SELECT attempts FROM otp_codes WHERE id = ?').get(otpId) as { attempts: number } | undefined;
    return row?.attempts || 0;
  }

  markOtpConsumed(otpId: string): void {
    const now = new Date().toISOString();
    this.db.prepare('UPDATE otp_codes SET consumed_at = ? WHERE id = ?').run(now, otpId);
  }

  isOtpRateLimited(phone: string, windowSeconds: number = 60): boolean {
    const cutoff = new Date(Date.now() - windowSeconds * 1000).toISOString();
    const countRow = this.db.prepare(`
      SELECT COUNT(*) as count FROM otp_codes
      WHERE phone = ? AND created_at > ?
    `).get(phone, cutoff) as { count: number };

    return countRow.count > 0;
  }

  // --- Leads ---
  addLead(lead: Omit<LeadDbRecord, 'id' | 'createdAt'>): LeadDbRecord {
    const id = `lead_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const createdAt = new Date().toISOString();

    this.db.prepare(`
      INSERT INTO leads (id, project_id, handle, owner_name, owner_phone, requested_action, desired_domain, temperature, notes, created_at)
      VALUES (@id, @projectId, @handle, @ownerName, @ownerPhone, @requestedAction, @desiredDomain, @temperature, @notes, @createdAt)
    `).run({
      id,
      projectId: lead.projectId,
      handle: lead.handle,
      ownerName: lead.ownerName || null,
      ownerPhone: lead.ownerPhone,
      requestedAction: lead.requestedAction,
      desiredDomain: lead.desiredDomain || null,
      temperature: lead.temperature || 'warm',
      notes: lead.notes || null,
      createdAt,
    });

    return {
      id,
      ...lead,
      ownerName: lead.ownerName || null,
      desiredDomain: lead.desiredDomain || null,
      notes: lead.notes || null,
      createdAt,
    };
  }

  getLeads(filterTemperature?: 'warm' | 'hot'): LeadDbRecord[] {
    let sql = `
      SELECT
        id, project_id as projectId, handle, owner_name as ownerName,
        owner_phone as ownerPhone, requested_action as requestedAction,
        desired_domain as desiredDomain, temperature, notes, created_at as createdAt
      FROM leads
    `;
    const params: any[] = [];
    if (filterTemperature) {
      sql += ' WHERE temperature = ?';
      params.push(filterTemperature);
    }
    sql += ' ORDER BY created_at DESC';

    return this.db.prepare(sql).all(...params) as LeadDbRecord[];
  }

  // --- Bookings ---
  addBooking(booking: Omit<BookingSubmissionDbRecord, 'id' | 'createdAt'>): BookingSubmissionDbRecord {
    const id = `booking_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const createdAt = new Date().toISOString();

    this.db.prepare(`
      INSERT INTO booking_submissions (id, project_id, customer_name, customer_phone, selected_service, preferred_time, created_at)
      VALUES (@id, @projectId, @customerName, @customerPhone, @selectedService, @preferredTime, @createdAt)
    `).run({
      id,
      projectId: booking.projectId,
      customerName: booking.customerName,
      customerPhone: booking.customerPhone,
      selectedService: booking.selectedService,
      preferredTime: booking.preferredTime,
      createdAt,
    });

    return { id, ...booking, createdAt };
  }

  getBookings(): BookingSubmissionDbRecord[] {
    return this.db.prepare(`
      SELECT
        id, project_id as projectId, customer_name as customerName,
        customer_phone as customerPhone, selected_service as selectedService,
        preferred_time as preferredTime, created_at as createdAt
      FROM booking_submissions
      ORDER BY created_at DESC
    `).all() as BookingSubmissionDbRecord[];
  }

  // --- Orders (Task 5.3) ---
  createOrder(order: Omit<OrderDbRecord, 'createdAt' | 'updatedAt'>): OrderDbRecord {
    const now = new Date().toISOString();
    const record: OrderDbRecord = {
      ...order,
      gateway: order.gateway || null,
      gatewayAuthority: order.gatewayAuthority || null,
      gatewayRefId: order.gatewayRefId || null,
      errorMessage: order.errorMessage || null,
      paidAt: order.paidAt || null,
      expiresAt: order.expiresAt || null,
      createdAt: now,
      updatedAt: now,
    };

    this.db.prepare(`
      INSERT INTO orders (id, user_id, project_id, plan_id, amount_toman, status, gateway, gateway_authority, gateway_ref_id, error_message, created_at, updated_at, paid_at, expires_at)
      VALUES (@id, @userId, @projectId, @planId, @amountToman, @status, @gateway, @gatewayAuthority, @gatewayRefId, @errorMessage, @createdAt, @updatedAt, @paidAt, @expiresAt)
    `).run({
      id: record.id,
      userId: record.userId,
      projectId: record.projectId,
      planId: record.planId,
      amountToman: record.amountToman,
      status: record.status,
      gateway: record.gateway,
      gatewayAuthority: record.gatewayAuthority,
      gatewayRefId: record.gatewayRefId,
      errorMessage: record.errorMessage,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      paidAt: record.paidAt,
      expiresAt: record.expiresAt,
    });

    return record;
  }

  getOrderById(orderId: string): OrderDbRecord | null {
    const row = this.db.prepare(`
      SELECT
        id, user_id as userId, project_id as projectId, plan_id as planId,
        amount_toman as amountToman, status, gateway, gateway_authority as gatewayAuthority,
        gateway_ref_id as gatewayRefId, error_message as errorMessage,
        created_at as createdAt, updated_at as updatedAt, paid_at as paidAt, expires_at as expiresAt
      FROM orders
      WHERE id = ?
    `).get(orderId) as OrderDbRecord | undefined;

    return row || null;
  }

  getOrderByAuthority(authority: string): OrderDbRecord | null {
    const row = this.db.prepare(`
      SELECT
        id, user_id as userId, project_id as projectId, plan_id as planId,
        amount_toman as amountToman, status, gateway, gateway_authority as gatewayAuthority,
        gateway_ref_id as gatewayRefId, error_message as errorMessage,
        created_at as createdAt, updated_at as updatedAt, paid_at as paidAt, expires_at as expiresAt
      FROM orders
      WHERE gateway_authority = ?
    `).get(authority) as OrderDbRecord | undefined;

    return row || null;
  }

  listOrdersForUser(userId: string): OrderDbRecord[] {
    return this.db.prepare(`
      SELECT
        id, user_id as userId, project_id as projectId, plan_id as planId,
        amount_toman as amountToman, status, gateway, gateway_authority as gatewayAuthority,
        gateway_ref_id as gatewayRefId, error_message as errorMessage,
        created_at as createdAt, updated_at as updatedAt, paid_at as paidAt, expires_at as expiresAt
      FROM orders
      WHERE user_id = ?
      ORDER BY created_at DESC
    `).all(userId) as OrderDbRecord[];
  }

  updateOrder(orderId: string, updates: Partial<Omit<OrderDbRecord, 'id' | 'createdAt'>>): OrderDbRecord | null {
    const existing = this.getOrderById(orderId);
    if (!existing) return null;

    const merged: OrderDbRecord = {
      ...existing,
      ...updates,
      updatedAt: new Date().toISOString(),
    };

    this.db.prepare(`
      UPDATE orders
      SET
        status = @status,
        gateway = @gateway,
        gateway_authority = @gatewayAuthority,
        gateway_ref_id = @gatewayRefId,
        error_message = @errorMessage,
        paid_at = @paidAt,
        expires_at = @expiresAt,
        updated_at = @updatedAt
      WHERE id = @id
    `).run({
      id: merged.id,
      status: merged.status,
      gateway: merged.gateway,
      gatewayAuthority: merged.gatewayAuthority,
      gatewayRefId: merged.gatewayRefId,
      errorMessage: merged.errorMessage,
      paidAt: merged.paidAt,
      expiresAt: merged.expiresAt,
      updatedAt: merged.updatedAt,
    });

    return merged;
  }

  // --- Entitlements (Task 5.3) ---
  createEntitlement(entitlement: Omit<EntitlementDbRecord, 'createdAt' | 'updatedAt'>): EntitlementDbRecord {
    const now = new Date().toISOString();
    const record: EntitlementDbRecord = {
      ...entitlement,
      expiresAt: entitlement.expiresAt || null,
      createdAt: now,
      updatedAt: now,
    };

    this.db.prepare(`
      INSERT INTO entitlements (id, user_id, project_id, plan_id, order_id, status, features_json, starts_at, expires_at, created_at, updated_at)
      VALUES (@id, @userId, @projectId, @planId, @orderId, @status, @featuresJson, @startsAt, @expiresAt, @createdAt, @updatedAt)
    `).run({
      id: record.id,
      userId: record.userId,
      projectId: record.projectId,
      planId: record.planId,
      orderId: record.orderId,
      status: record.status,
      featuresJson: record.featuresJson,
      startsAt: record.startsAt,
      expiresAt: record.expiresAt,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    });

    return record;
  }

  getEntitlementById(entitlementId: string): EntitlementDbRecord | null {
    const row = this.db.prepare(`
      SELECT
        id, user_id as userId, project_id as projectId, plan_id as planId,
        order_id as orderId, status, features_json as featuresJson,
        starts_at as startsAt, expires_at as expiresAt, created_at as createdAt, updated_at as updatedAt
      FROM entitlements
      WHERE id = ?
    `).get(entitlementId) as EntitlementDbRecord | undefined;

    return row || null;
  }

  getActiveEntitlementForProject(projectId: string): EntitlementDbRecord | null {
    const row = this.db.prepare(`
      SELECT
        id, user_id as userId, project_id as projectId, plan_id as planId,
        order_id as orderId, status, features_json as featuresJson,
        starts_at as startsAt, expires_at as expiresAt, created_at as createdAt, updated_at as updatedAt
      FROM entitlements
      WHERE project_id = ? AND status = 'active'
      ORDER BY created_at DESC
      LIMIT 1
    `).get(projectId) as EntitlementDbRecord | undefined;

    return row || null;
  }

  getEntitlementByOrderId(orderId: string): EntitlementDbRecord | null {
    const row = this.db.prepare(`
      SELECT
        id, user_id as userId, project_id as projectId, plan_id as planId,
        order_id as orderId, status, features_json as featuresJson,
        starts_at as startsAt, expires_at as expiresAt, created_at as createdAt, updated_at as updatedAt
      FROM entitlements
      WHERE order_id = ?
      LIMIT 1
    `).get(orderId) as EntitlementDbRecord | undefined;

    return row || null;
  }

  // --- Admin Operations (Task 7.1) ---
  getAdminOverview(): AdminOverviewStats {
    const usersCount = (this.db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number }).count;

    const siteRows = this.db.prepare(`
      SELECT status, COUNT(*) as count
      FROM projects
      GROUP BY status
    `).all() as { status: string; count: number }[];

    let liveSites = 0;
    let draftSites = 0;
    for (const row of siteRows) {
      if (row.status === 'live') liveSites = row.count;
      else if (row.status === 'draft') draftSites = row.count;
    }
    const totalSites = liveSites + draftSites;

    const orderRows = this.db.prepare(`
      SELECT status, COUNT(*) as count
      FROM orders
      GROUP BY status
    `).all() as { status: string; count: number }[];

    let pendingOrders = 0;
    let paidOrders = 0;
    let failedOrders = 0;
    let expiredOrders = 0;
    for (const row of orderRows) {
      if (row.status === 'pending_payment') pendingOrders = row.count;
      else if (row.status === 'paid') paidOrders = row.count;
      else if (row.status === 'failed') failedOrders = row.count;
      else if (row.status === 'expired') expiredOrders = row.count;
    }
    const totalOrders = pendingOrders + paidOrders + failedOrders + expiredOrders;

    const activeEntitlements = (this.db.prepare(`
      SELECT COUNT(*) as count FROM entitlements WHERE status = 'active'
    `).get() as { count: number }).count;

    const revenueRow = this.db.prepare(`
      SELECT COALESCE(SUM(amount_toman), 0) as total FROM orders WHERE status = 'paid'
    `).get() as { total: number };

    return {
      users: { total: usersCount },
      sites: { total: totalSites, live: liveSites, draft: draftSites },
      orders: {
        total: totalOrders,
        pending_payment: pendingOrders,
        paid: paidOrders,
        failed: failedOrders,
        expired: expiredOrders,
      },
      activeEntitlements: { total: activeEntitlements },
      revenue: { totalToman: revenueRow.total || 0 },
    };
  }

  listAdminUsers(options?: { page?: number; pageSize?: number }): PaginatedResult<AdminUserItem> {
    const page = Math.max(1, options?.page || 1);
    const pageSize = Math.max(1, Math.min(100, options?.pageSize || 20));
    const offset = (page - 1) * pageSize;

    const total = (this.db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number }).count;

    const rows = this.db.prepare(`
      SELECT
        u.id,
        u.phone,
        u.created_at as createdAt,
        u.updated_at as updatedAt,
        COUNT(p.id) as siteCount
      FROM users u
      LEFT JOIN projects p ON p.owner_user_id = u.id
      GROUP BY u.id
      ORDER BY u.created_at DESC
      LIMIT ? OFFSET ?
    `).all(pageSize, offset) as AdminUserItem[];

    return {
      items: rows,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize) || 1,
      },
    };
  }

  listAdminSites(options?: {
    page?: number;
    pageSize?: number;
    status?: 'draft' | 'live' | 'all';
    handle?: string;
  }): PaginatedResult<AdminSiteItem> {
    const page = Math.max(1, options?.page || 1);
    const pageSize = Math.max(1, Math.min(100, options?.pageSize || 20));
    const offset = (page - 1) * pageSize;

    const whereClauses: string[] = [];
    const params: any[] = [];

    if (options?.status && options.status !== 'all') {
      whereClauses.push('p.status = ?');
      params.push(options.status);
    }
    if (options?.handle && options.handle.trim()) {
      const cleanHandle = `%${options.handle.trim().toLowerCase()}%`;
      whereClauses.push('(lower(p.handle) LIKE ? OR lower(p.subdomain) LIKE ?)');
      params.push(cleanHandle, cleanHandle);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const countRow = this.db.prepare(`
      SELECT COUNT(*) as count
      FROM projects p
      ${whereSql}
    `).get(...params) as { count: number };
    const total = countRow.count;

    const rows = this.db.prepare(`
      SELECT
        p.id,
        p.handle,
        p.subdomain,
        p.custom_domain as customDomain,
        p.tier,
        p.status,
        p.created_at as createdAt,
        p.updated_at as updatedAt,
        p.owner_user_id as ownerUserId,
        u.phone as ownerPhone
      FROM projects p
      LEFT JOIN users u ON p.owner_user_id = u.id
      ${whereSql}
      ORDER BY p.updated_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, pageSize, offset) as AdminSiteItem[];

    return {
      items: rows,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize) || 1,
      },
    };
  }

  listAdminOrders(options?: {
    page?: number;
    pageSize?: number;
    status?: OrderStatus | 'all';
  }): PaginatedResult<AdminOrderItem> {
    const page = Math.max(1, options?.page || 1);
    const pageSize = Math.max(1, Math.min(100, options?.pageSize || 20));
    const offset = (page - 1) * pageSize;

    const whereClauses: string[] = [];
    const params: any[] = [];

    if (options?.status && options.status !== 'all') {
      whereClauses.push('o.status = ?');
      params.push(options.status);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const countRow = this.db.prepare(`
      SELECT COUNT(*) as count
      FROM orders o
      ${whereSql}
    `).get(...params) as { count: number };
    const total = countRow.count;

    const rows = this.db.prepare(`
      SELECT
        o.id,
        o.user_id as userId,
        u.phone as userPhone,
        o.project_id as projectId,
        p.handle as projectHandle,
        o.plan_id as planId,
        o.amount_toman as amountToman,
        o.status,
        o.gateway,
        o.gateway_authority as gatewayAuthority,
        o.gateway_ref_id as gatewayRefId,
        o.error_message as errorMessage,
        o.created_at as createdAt,
        o.updated_at as updatedAt,
        o.paid_at as paidAt,
        o.expires_at as expiresAt
      FROM orders o
      LEFT JOIN users u ON o.user_id = u.id
      LEFT JOIN projects p ON o.project_id = p.id
      ${whereSql}
      ORDER BY o.created_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, pageSize, offset) as AdminOrderItem[];

    return {
      items: rows,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize) || 1,
      },
    };
  }
}

/**
 * In-Memory Test Double Implementation of IRepository.
 * Used exclusively for fast unit testing / isolated tests.
 */
export class InMemoryRepository implements IRepository {
  private projects: Map<string, SiteProjectConfig> = new Map();
  private users: Map<string, UserDbRecord> = new Map();
  private sessions: Map<string, SessionDbRecord> = new Map();
  private sessionTokenMap: Map<string, string> = new Map(); // tokenHash -> sessionId
  private otpCodes: OtpCodeDbRecord[] = [];
  private leads: LeadDbRecord[] = [];
  private bookings: BookingSubmissionDbRecord[] = [];
  private orders: Map<string, OrderDbRecord> = new Map();
  private entitlements: Map<string, EntitlementDbRecord> = new Map();

  // Projects
  saveProject(config: SiteProjectConfig, ownerUserId?: string | null): void {
    const finalOwner = ownerUserId !== undefined ? ownerUserId : config.ownerUserId;
    const cloned = { ...config, ownerUserId: finalOwner, updatedAt: new Date().toISOString() };
    this.projects.set(cloned.projectId, cloned);
  }

  getProject(idOrHandleOrSubdomain: string): SiteProjectConfig | null {
    const clean = idOrHandleOrSubdomain.replace(/^@/, '').toLowerCase().trim();
    for (const p of this.projects.values()) {
      if (
        p.projectId === idOrHandleOrSubdomain ||
        p.business.handle.toLowerCase() === clean ||
        p.publish.subdomain.toLowerCase() === clean
      ) {
        return p;
      }
    }
    return null;
  }

  getProjectRecord(idOrHandleOrSubdomain: string): ProjectDbRecord | null {
    const p = this.getProject(idOrHandleOrSubdomain);
    if (!p) return null;
    return {
      id: p.projectId,
      handle: p.business.handle,
      subdomain: p.publish.subdomain,
      customDomain: p.publish.customDomain,
      tier: p.tier,
      configJson: JSON.stringify(p),
      status: p.publish.status,
      createdAt: p.createdAt || new Date().toISOString(),
      updatedAt: p.updatedAt || new Date().toISOString(),
      ownerUserId: p.ownerUserId,
    };
  }

  listProjects(filter?: { ownerUserId?: string; status?: 'draft' | 'live' }): SiteProjectConfig[] {
    const list: SiteProjectConfig[] = [];
    for (const p of this.projects.values()) {
      if (filter?.ownerUserId && p.ownerUserId !== filter.ownerUserId) continue;
      if (filter?.status && p.publish.status !== filter.status) continue;
      list.push(p);
    }
    return list.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  }

  linkProjectToOwner(idOrHandleOrSubdomain: string, ownerUserId: string): SiteProjectConfig | null {
    const p = this.getProject(idOrHandleOrSubdomain);
    if (!p || (p.ownerUserId && p.ownerUserId !== ownerUserId)) return null;
    p.ownerUserId = ownerUserId;
    p.updatedAt = new Date().toISOString();
    this.saveProject(p, ownerUserId);
    return p;
  }

  deleteProject(projectId: string, ownerUserId?: string): boolean {
    const p = this.projects.get(projectId);
    if (!p) return false;
    if (ownerUserId && p.ownerUserId !== ownerUserId) return false;
    return this.projects.delete(projectId);
  }

  // Users
  findOrCreateUserByPhone(phone: string): UserDbRecord {
    for (const u of this.users.values()) {
      if (u.phone === phone) return u;
    }
    const id = `user_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date().toISOString();
    const user: UserDbRecord = { id, phone, createdAt: now, updatedAt: now };
    this.users.set(id, user);
    return user;
  }

  getUserById(id: string): UserDbRecord | null {
    return this.users.get(id) || null;
  }

  getUserByPhone(phone: string): UserDbRecord | null {
    for (const u of this.users.values()) {
      if (u.phone === phone) return u;
    }
    return null;
  }

  // Sessions
  createSession(userId: string, ttlMs: number = 30 * 24 * 60 * 60 * 1000): { session: SessionDbRecord; rawToken: string } {
    const rawToken = generateSessionToken();
    const tokenHash = hashSessionToken(rawToken);
    const id = `sess_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlMs).toISOString();
    const createdAt = now.toISOString();

    const session: SessionDbRecord = { id, userId, tokenHash, expiresAt, createdAt };
    this.sessions.set(id, session);
    this.sessionTokenMap.set(tokenHash, id);

    return { session, rawToken };
  }

  validateSession(rawToken: string): { session: SessionDbRecord; user: UserDbRecord } | null {
    if (!rawToken) return null;
    const tokenHash = hashSessionToken(rawToken.trim());
    const sessId = this.sessionTokenMap.get(tokenHash);
    if (!sessId) return null;

    const session = this.sessions.get(sessId);
    if (!session) return null;
    if (new Date(session.expiresAt) <= new Date()) return null;

    const user = this.users.get(session.userId);
    if (!user) return null;

    return { session, user };
  }

  deleteSession(rawToken: string): boolean {
    if (!rawToken) return false;
    const tokenHash = hashSessionToken(rawToken.trim());
    const sessId = this.sessionTokenMap.get(tokenHash);
    if (!sessId) return false;

    this.sessionTokenMap.delete(tokenHash);
    return this.sessions.delete(sessId);
  }

  // OTP
  createOtp(phone: string, code: string, ttlMs: number = 2 * 60 * 1000): OtpCodeDbRecord {
    const id = `otp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date();
    const createdAt = now.toISOString();
    const expiresAt = new Date(now.getTime() + ttlMs).toISOString();
    const codeHash = hashOtpCode(code, phone);

    const record: OtpCodeDbRecord = {
      id,
      phone,
      codeHash,
      expiresAt,
      attempts: 0,
      consumedAt: null,
      createdAt,
    };
    this.otpCodes.push(record);
    return record;
  }

  getLatestActiveOtp(phone: string): OtpCodeDbRecord | null {
    const now = new Date();
    const active = this.otpCodes
      .filter((o) => o.phone === phone && !o.consumedAt && new Date(o.expiresAt) > now)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return active[0] || null;
  }

  incrementOtpAttempts(otpId: string): number {
    const otp = this.otpCodes.find((o) => o.id === otpId);
    if (otp) {
      otp.attempts += 1;
      return otp.attempts;
    }
    return 0;
  }

  markOtpConsumed(otpId: string): void {
    const otp = this.otpCodes.find((o) => o.id === otpId);
    if (otp) {
      otp.consumedAt = new Date().toISOString();
    }
  }

  isOtpRateLimited(phone: string, windowSeconds: number = 60): boolean {
    const cutoff = Date.now() - windowSeconds * 1000;
    const recent = this.otpCodes.filter(
      (o) => o.phone === phone && new Date(o.createdAt).getTime() > cutoff
    );
    return recent.length > 0;
  }

  // Leads
  addLead(lead: Omit<LeadDbRecord, 'id' | 'createdAt'>): LeadDbRecord {
    const record: LeadDbRecord = {
      ...lead,
      ownerName: lead.ownerName || null,
      desiredDomain: lead.desiredDomain || null,
      notes: lead.notes || null,
      id: `lead_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      createdAt: new Date().toISOString(),
    };
    this.leads.unshift(record);
    return record;
  }

  getLeads(filterTemperature?: 'warm' | 'hot'): LeadDbRecord[] {
    if (filterTemperature) {
      return this.leads.filter((l) => l.temperature === filterTemperature);
    }
    return this.leads;
  }

  // Bookings
  addBooking(booking: Omit<BookingSubmissionDbRecord, 'id' | 'createdAt'>): BookingSubmissionDbRecord {
    const record: BookingSubmissionDbRecord = {
      ...booking,
      id: `booking_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      createdAt: new Date().toISOString(),
    };
    this.bookings.unshift(record);
    return record;
  }

  getBookings(): BookingSubmissionDbRecord[] {
    return this.bookings;
  }

  // --- Orders (Task 5.3) ---
  createOrder(order: Omit<OrderDbRecord, 'createdAt' | 'updatedAt'>): OrderDbRecord {
    const now = new Date().toISOString();
    const record: OrderDbRecord = {
      ...order,
      gateway: order.gateway || null,
      gatewayAuthority: order.gatewayAuthority || null,
      gatewayRefId: order.gatewayRefId || null,
      errorMessage: order.errorMessage || null,
      paidAt: order.paidAt || null,
      expiresAt: order.expiresAt || null,
      createdAt: now,
      updatedAt: now,
    };
    this.orders.set(record.id, record);
    return record;
  }

  getOrderById(orderId: string): OrderDbRecord | null {
    return this.orders.get(orderId) || null;
  }

  getOrderByAuthority(authority: string): OrderDbRecord | null {
    for (const ord of this.orders.values()) {
      if (ord.gatewayAuthority === authority) {
        return ord;
      }
    }
    return null;
  }

  listOrdersForUser(userId: string): OrderDbRecord[] {
    const list: OrderDbRecord[] = [];
    for (const ord of this.orders.values()) {
      if (ord.userId === userId) {
        list.push(ord);
      }
    }
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  updateOrder(orderId: string, updates: Partial<Omit<OrderDbRecord, 'id' | 'createdAt'>>): OrderDbRecord | null {
    const existing = this.orders.get(orderId);
    if (!existing) return null;

    const merged: OrderDbRecord = {
      ...existing,
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    this.orders.set(orderId, merged);
    return merged;
  }

  // --- Entitlements (Task 5.3) ---
  createEntitlement(entitlement: Omit<EntitlementDbRecord, 'createdAt' | 'updatedAt'>): EntitlementDbRecord {
    const now = new Date().toISOString();
    const record: EntitlementDbRecord = {
      ...entitlement,
      expiresAt: entitlement.expiresAt || null,
      createdAt: now,
      updatedAt: now,
    };
    this.entitlements.set(record.id, record);
    return record;
  }

  getEntitlementById(entitlementId: string): EntitlementDbRecord | null {
    return this.entitlements.get(entitlementId) || null;
  }

  getActiveEntitlementForProject(projectId: string): EntitlementDbRecord | null {
    const active: EntitlementDbRecord[] = [];
    for (const ent of this.entitlements.values()) {
      if (ent.projectId === projectId && ent.status === 'active') {
        active.push(ent);
      }
    }
    if (active.length === 0) return null;
    active.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return active[0];
  }

  getEntitlementByOrderId(orderId: string): EntitlementDbRecord | null {
    for (const ent of this.entitlements.values()) {
      if (ent.orderId === orderId) {
        return ent;
      }
    }
    return null;
  }

  // --- Admin Operations (Task 7.1 Test Double) ---
  getAdminOverview(): AdminOverviewStats {
    const usersCount = this.users.size;

    let liveSites = 0;
    let draftSites = 0;
    for (const p of this.projects.values()) {
      if (p.publish?.status === 'live') liveSites++;
      else draftSites++;
    }

    let pendingOrders = 0;
    let paidOrders = 0;
    let failedOrders = 0;
    let expiredOrders = 0;
    let revenueToman = 0;

    for (const o of this.orders.values()) {
      if (o.status === 'pending_payment') pendingOrders++;
      else if (o.status === 'paid') {
        paidOrders++;
        revenueToman += o.amountToman;
      } else if (o.status === 'failed') failedOrders++;
      else if (o.status === 'expired') expiredOrders++;
    }

    let activeEnts = 0;
    for (const e of this.entitlements.values()) {
      if (e.status === 'active') activeEnts++;
    }

    return {
      users: { total: usersCount },
      sites: { total: liveSites + draftSites, live: liveSites, draft: draftSites },
      orders: {
        total: pendingOrders + paidOrders + failedOrders + expiredOrders,
        pending_payment: pendingOrders,
        paid: paidOrders,
        failed: failedOrders,
        expired: expiredOrders,
      },
      activeEntitlements: { total: activeEnts },
      revenue: { totalToman: revenueToman },
    };
  }

  listAdminUsers(options?: { page?: number; pageSize?: number }): PaginatedResult<AdminUserItem> {
    const page = Math.max(1, options?.page || 1);
    const pageSize = Math.max(1, Math.min(100, options?.pageSize || 20));
    const offset = (page - 1) * pageSize;

    const allUsers = Array.from(this.users.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const total = allUsers.length;

    const sliced = allUsers.slice(offset, offset + pageSize);
    const items: AdminUserItem[] = sliced.map((u) => {
      let siteCount = 0;
      for (const p of this.projects.values()) {
        if (p.ownerUserId === u.id) siteCount++;
      }
      return {
        id: u.id,
        phone: u.phone,
        createdAt: u.createdAt,
        updatedAt: u.updatedAt,
        siteCount,
      };
    });

    return {
      items,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize) || 1,
      },
    };
  }

  listAdminSites(options?: {
    page?: number;
    pageSize?: number;
    status?: 'draft' | 'live' | 'all';
    handle?: string;
  }): PaginatedResult<AdminSiteItem> {
    const page = Math.max(1, options?.page || 1);
    const pageSize = Math.max(1, Math.min(100, options?.pageSize || 20));
    const offset = (page - 1) * pageSize;

    let all = Array.from(this.projects.values()).map((p) => {
      const ownerUser = p.ownerUserId ? this.users.get(p.ownerUserId) : undefined;
      const status: 'draft' | 'live' = p.publish?.status === 'live' ? 'live' : 'draft';
      return {
        id: p.projectId,
        handle: p.business.handle,
        subdomain: p.publish?.subdomain || p.business.handle,
        customDomain: p.publish?.customDomain || null,
        tier: p.tier,
        status,
        createdAt: p.createdAt || new Date().toISOString(),
        updatedAt: p.updatedAt || p.createdAt || new Date().toISOString(),
        ownerUserId: p.ownerUserId || null,
        ownerPhone: ownerUser?.phone || p.publish?.ownerPhone || null,
      };
    });

    if (options?.status && options.status !== 'all') {
      all = all.filter((s) => s.status === options.status);
    }
    if (options?.handle && options.handle.trim()) {
      const q = options.handle.trim().toLowerCase();
      all = all.filter((s) => s.handle.toLowerCase().includes(q) || s.subdomain.toLowerCase().includes(q));
    }

    all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const total = all.length;
    const items = all.slice(offset, offset + pageSize);

    return {
      items,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize) || 1,
      },
    };
  }

  listAdminOrders(options?: {
    page?: number;
    pageSize?: number;
    status?: OrderStatus | 'all';
  }): PaginatedResult<AdminOrderItem> {
    const page = Math.max(1, options?.page || 1);
    const pageSize = Math.max(1, Math.min(100, options?.pageSize || 20));
    const offset = (page - 1) * pageSize;

    let all = Array.from(this.orders.values()).map((o) => {
      const user = this.users.get(o.userId);
      const proj = this.projects.get(o.projectId);
      return {
        id: o.id,
        userId: o.userId,
        userPhone: user?.phone || null,
        projectId: o.projectId,
        projectHandle: proj?.business?.handle || null,
        planId: o.planId,
        amountToman: o.amountToman,
        status: o.status,
        gateway: o.gateway,
        gatewayAuthority: o.gatewayAuthority,
        gatewayRefId: o.gatewayRefId,
        errorMessage: o.errorMessage,
        createdAt: o.createdAt,
        updatedAt: o.updatedAt,
        paidAt: o.paidAt,
        expiresAt: o.expiresAt,
      };
    });

    if (options?.status && options.status !== 'all') {
      all = all.filter((o) => o.status === options.status);
    }

    all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const total = all.length;
    const items = all.slice(offset, offset + pageSize);

    return {
      items,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize) || 1,
      },
    };
  }
}

let repositorySingleton: IRepository | null = null;

/**
 * Returns the repository instance.
 * Default is persistent SqliteRepository (backed by better-sqlite3).
 * Set REPOSITORY_MODE='memory' to use InMemoryRepository as a test double.
 */
export function getRepository(customPath?: string): IRepository {
  if (process.env.REPOSITORY_MODE === 'memory') {
    if (!repositorySingleton || !(repositorySingleton instanceof InMemoryRepository)) {
      repositorySingleton = new InMemoryRepository();
    }
    return repositorySingleton;
  }

  if (!repositorySingleton || !(repositorySingleton instanceof SqliteRepository) || customPath) {
    repositorySingleton = new SqliteRepository(customPath);
  }
  return repositorySingleton;
}
