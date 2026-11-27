import {
  SiteProjectConfig,
  LeadDbRecord,
  BookingSubmissionDbRecord,
  UserDbRecord,
  SessionDbRecord,
  OtpCodeDbRecord,
  OrderDbRecord,
  EntitlementDbRecord,
  OrderStatus,
  AdminOverviewStats,
  AdminUserItem,
  AdminSiteItem,
  AdminOrderItem,
  PaginatedResult,
  IRepository,
  getRepository,
  InMemoryRepository,
} from '@instasite/shared';

const DEMO_PROJECT_CONFIG: SiteProjectConfig = {
  projectId: 'demo-doctor-jabbari',
  tier: 'fast',
  business: {
    handle: 'doctor.jabbari',
    vertical: 'beauty-clinic',
    name: 'کلینیک تخصصی دکتر علیرضا جباری',
    tagline: 'ارائه جدیدترین خدمات جوانسازی، پوست، مو و لیزر با کادری مجرب',
    brandTone: 'پزشکی و لوکس',
    logo: '/storage/sites/doctor.jabbari/assets/logo.webp',
    heroImage: '/storage/sites/doctor.jabbari/assets/hero.webp',
    phones: ['09123456789', '02122003344'],
    whatsapp: 'https://wa.me/989123456789',
    socials: {
      instagram: 'doctor.jabbari',
      telegram: null,
    },
    addresses: [
      {
        branch: 'شعبه جردن',
        text: 'تهران، بلوار نلسون ماندلا، خیابان تندیس، پلاک ۱۲',
      },
    ],
    services: [
      {
        id: 'srv-1',
        title: 'جوانسازی و لیفت صورت',
        description: 'تحریک کلاژن‌سازی پوست با فناوری‌های نوین',
        image: '/storage/sites/doctor.jabbari/assets/service-1.webp',
      },
      {
        id: 'srv-2',
        title: 'کاشت مو و ابرو طبیعی',
        description: 'طراحی خط رویش با بالاترین تراکم و ماندگاری بالا',
        image: '/storage/sites/doctor.jabbari/assets/service-2.webp',
      },
    ],
    gallery: [
      '/storage/sites/doctor.jabbari/assets/gallery-1.webp',
      '/storage/sites/doctor.jabbari/assets/gallery-2.webp',
    ],
    faqs: [
      {
        question: 'آیا جلسات مشاوره پوست و مو رایگان است؟',
        answer: 'بله، مشاوره اولیه و ارزیابی شرایط پوستی مراجعین با هماهنگی قبلی انجام می‌شود.',
      },
    ],
  },
  design: {
    template: 'classic',
    paletteId: 'wine-gold',
    tokens: {
      '--color-primary': '#720938',
      '--color-secondary': '#C9A84E',
      '--color-bg': '#FDFBF7',
      '--color-surface': '#FFFFFF',
      '--color-text': '#1F1A1C',
    },
    customLayoutSpec: null,
  },
  sectionsOrder: [
    { key: 'hero', enabled: true },
    { key: 'services', enabled: true },
    { key: 'gallery', enabled: true },
    { key: 'steps', enabled: true },
    { key: 'testimonials', enabled: true },
    { key: 'faq', enabled: true },
    { key: 'booking', enabled: true },
    { key: 'contact', enabled: true },
  ],
  studioMeta: {
    aiEditsUsed: 0,
    aiEditsLimit: 3,
    showAppwebinoBadge: true,
  },
  publish: {
    mode: 'subdomain',
    subdomain: 'doctorjabbari',
    customDomain: null,
    ownerPhone: '09123456789',
    consentAcceptedAt: new Date().toISOString(),
    status: 'live',
  },
};

/**
 * In-Memory ProjectStore kept strictly as an explicit test double.
 */
export class InMemoryProjectStore extends InMemoryRepository {
  constructor() {
    super();
    this.saveProject(DEMO_PROJECT_CONFIG);
  }
}

/**
 * Real Persistent ProjectStore backed by SQLite Repository (better-sqlite3).
 * This is the production and development runtime path.
 */
export class PersistentProjectStore {
  private repo: IRepository;

  constructor(repo?: IRepository) {
    this.repo = repo || getRepository();
    // Seed initial demo project if not present
    if (!this.repo.getProject('demo-doctor-jabbari')) {
      this.repo.saveProject(DEMO_PROJECT_CONFIG);
    }
  }

  getRepository(): IRepository {
    return this.repo;
  }

  // Projects
  saveProject(config: SiteProjectConfig, ownerUserId?: string | null): void {
    this.repo.saveProject(config, ownerUserId);
  }

  getProject(idOrHandle: string): SiteProjectConfig | undefined {
    const res = this.repo.getProject(idOrHandle);
    return res || undefined;
  }

  getAllProjects(ownerUserId?: string): SiteProjectConfig[] {
    return this.repo.listProjects(ownerUserId ? { ownerUserId } : undefined);
  }

  linkProjectToOwner(idOrHandle: string, ownerUserId: string): SiteProjectConfig | null {
    return this.repo.linkProjectToOwner(idOrHandle, ownerUserId);
  }

  deleteProject(projectId: string, ownerUserId?: string): boolean {
    return this.repo.deleteProject(projectId, ownerUserId);
  }

  // Users
  findOrCreateUserByPhone(phone: string): UserDbRecord {
    return this.repo.findOrCreateUserByPhone(phone);
  }

  getUserById(id: string): UserDbRecord | null {
    return this.repo.getUserById(id);
  }

  getUserByPhone(phone: string): UserDbRecord | null {
    return this.repo.getUserByPhone(phone);
  }

  // Sessions
  createSession(userId: string, ttlMs?: number): { session: SessionDbRecord; rawToken: string } {
    return this.repo.createSession(userId, ttlMs);
  }

  validateSession(rawToken: string): { session: SessionDbRecord; user: UserDbRecord } | null {
    return this.repo.validateSession(rawToken);
  }

  deleteSession(rawToken: string): boolean {
    return this.repo.deleteSession(rawToken);
  }

  // OTP
  createOtp(phone: string, code: string, ttlMs?: number): OtpCodeDbRecord {
    return this.repo.createOtp(phone, code, ttlMs);
  }

  getLatestActiveOtp(phone: string): OtpCodeDbRecord | null {
    return this.repo.getLatestActiveOtp(phone);
  }

  incrementOtpAttempts(otpId: string): number {
    return this.repo.incrementOtpAttempts(otpId);
  }

  markOtpConsumed(otpId: string): void {
    this.repo.markOtpConsumed(otpId);
  }

  isOtpRateLimited(phone: string, windowSeconds?: number): boolean {
    return this.repo.isOtpRateLimited(phone, windowSeconds);
  }

  // Leads
  addLead(lead: Omit<LeadDbRecord, 'id' | 'createdAt'>): LeadDbRecord {
    return this.repo.addLead(lead);
  }

  getLeads(filterTemperature?: 'warm' | 'hot'): LeadDbRecord[] {
    return this.repo.getLeads(filterTemperature);
  }

  // Bookings
  addBooking(booking: Omit<BookingSubmissionDbRecord, 'id' | 'createdAt'>): BookingSubmissionDbRecord {
    return this.repo.addBooking(booking);
  }

  getBookings(): BookingSubmissionDbRecord[] {
    return this.repo.getBookings();
  }

  // Orders (Task 5.3)
  createOrder(order: Omit<OrderDbRecord, 'createdAt' | 'updatedAt'>): OrderDbRecord {
    return this.repo.createOrder(order);
  }

  getOrderById(orderId: string): OrderDbRecord | null {
    return this.repo.getOrderById(orderId);
  }

  getOrderByAuthority(authority: string): OrderDbRecord | null {
    return this.repo.getOrderByAuthority(authority);
  }

  listOrdersForUser(userId: string): OrderDbRecord[] {
    return this.repo.listOrdersForUser(userId);
  }

  updateOrder(orderId: string, updates: Partial<Omit<OrderDbRecord, 'id' | 'createdAt'>>): OrderDbRecord | null {
    return this.repo.updateOrder(orderId, updates);
  }

  // Entitlements (Task 5.3)
  createEntitlement(entitlement: Omit<EntitlementDbRecord, 'createdAt' | 'updatedAt'>): EntitlementDbRecord {
    return this.repo.createEntitlement(entitlement);
  }

  getEntitlementById(entitlementId: string): EntitlementDbRecord | null {
    return this.repo.getEntitlementById(entitlementId);
  }

  getActiveEntitlementForProject(projectId: string): EntitlementDbRecord | null {
    return this.repo.getActiveEntitlementForProject(projectId);
  }

  getEntitlementByOrderId(orderId: string): EntitlementDbRecord | null {
    return this.repo.getEntitlementByOrderId(orderId);
  }

  // Admin Operations (Task 7.1)
  getAdminOverview(): AdminOverviewStats {
    return this.repo.getAdminOverview();
  }

  listAdminUsers(options?: { page?: number; pageSize?: number }): PaginatedResult<AdminUserItem> {
    return this.repo.listAdminUsers(options);
  }

  listAdminSites(options?: {
    page?: number;
    pageSize?: number;
    status?: 'draft' | 'live' | 'all';
    handle?: string;
  }): PaginatedResult<AdminSiteItem> {
    return this.repo.listAdminSites(options);
  }

  listAdminOrders(options?: {
    page?: number;
    pageSize?: number;
    status?: OrderStatus | 'all';
  }): PaginatedResult<AdminOrderItem> {
    return this.repo.listAdminOrders(options);
  }
}

// Global runtime singleton backed by real SQLite driver
if (!(globalThis as any).__instasite_sqlite_store__) {
  (globalThis as any).__instasite_sqlite_store__ = new PersistentProjectStore();
}

export const store = new Proxy({} as PersistentProjectStore, {
  get(_target, prop) {
    if (!(globalThis as any).__instasite_sqlite_store__) {
      (globalThis as any).__instasite_sqlite_store__ = new PersistentProjectStore();
    }
    const active = (globalThis as any).__instasite_sqlite_store__;
    const val = active[prop];
    if (typeof val === 'function') {
      return val.bind(active);
    }
    return val;
  },
});
