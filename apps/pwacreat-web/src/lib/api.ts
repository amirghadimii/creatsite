import type {
  SessionResponse,
  RequestOtpResponse,
  VerifyOtpResponse,
  SiteListItem,
  GetSitesResponse,
  ClaimSiteResponse,
} from './api-types';
export type { ApiUser, ApiErrorResponse } from './api-types';
import type { SiteData, CatalogItem } from './canonicalData';

export class ApiError extends Error {
  status: number;
  data: any;
  retryAfter?: number;
  remainingAttempts?: number;

  constructor(status: number, message: string, data?: any) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
    if (data?.retryAfter !== undefined) {
      this.retryAfter = Number(data.retryAfter);
    }
    if (data?.remainingAttempts !== undefined) {
      this.remainingAttempts = Number(data.remainingAttempts);
    }
  }

  isUnauthorized(): boolean {
    return this.status === 401;
  }

  isForbidden(): boolean {
    return this.status === 403;
  }

  isRateLimited(): boolean {
    return this.status === 429;
  }

  isBadRequest(): boolean {
    return this.status === 400;
  }
}

export class ApiClient {
  private baseUrl: string;
  private token: string | null = null;
  private storageKey = 'instasite_session_token';

  constructor(baseUrl?: string) {
    if (baseUrl !== undefined) {
      this.baseUrl = baseUrl.replace(/\/+$/, '');
    } else {
      const envBaseUrl =
        (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_API_BASE_URL) ||
        (typeof process !== 'undefined' &&
          (process.env?.VITE_API_BASE_URL || process.env?.NEXT_PUBLIC_API_BASE_URL)) ||
        '';
      this.baseUrl = String(envBaseUrl).replace(/\/+$/, '');
    }

    // Initialize token from localStorage if in browser environment
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        this.token = window.localStorage.getItem(this.storageKey);
      } catch {
        this.token = null;
      }
    }
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  setBaseUrl(url: string): void {
    this.baseUrl = url.replace(/\/+$/, '');
  }

  getToken(): string | null {
    return this.token;
  }

  setToken(token: string | null): void {
    this.token = token;
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        if (token) {
          window.localStorage.setItem(this.storageKey, token);
        } else {
          window.localStorage.removeItem(this.storageKey);
        }
      } catch {}
    }
  }

  clearToken(): void {
    this.setToken(null);
  }

  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const url = `${this.baseUrl}${cleanPath}`;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    const fetchOptions: RequestInit = {
      ...options,
      headers,
      credentials: 'include',
    };

    const response = await fetch(url, fetchOptions);

    let data: any = null;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      try {
        data = await response.json();
      } catch {
        data = null;
      }
    } else {
      try {
        data = await response.text();
      } catch {
        data = null;
      }
    }

    if (!response.ok) {
      const errorMessage =
        (data && typeof data === 'object' && (data.error || data.message)) ||
        `HTTP ${response.status} ${response.statusText}`;
      throw new ApiError(response.status, String(errorMessage), data);
    }

    return data as T;
  }

  async requestOtp(phone: string): Promise<RequestOtpResponse> {
    return this.request<RequestOtpResponse>('/api/auth/otp', {
      method: 'POST',
      body: JSON.stringify({ phone }),
    });
  }

  async verifyOtp(phone: string, code: string): Promise<VerifyOtpResponse> {
    const res = await this.request<VerifyOtpResponse>('/api/auth/otp', {
      method: 'POST',
      body: JSON.stringify({ phone, code }),
    });

    if (res?.token) {
      this.setToken(res.token);
    }

    return res;
  }

  async checkSession(): Promise<SessionResponse> {
    try {
      const res = await this.request<SessionResponse>('/api/auth/session', {
        method: 'GET',
      });
      return res;
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 401) {
        this.clearToken();
        return { authenticated: false };
      }
      throw err;
    }
  }

  async logout(): Promise<{ success: boolean; message: string }> {
    try {
      const res = await this.request<{ success: boolean; message: string }>('/api/auth/session', {
        method: 'DELETE',
      });
      this.clearToken();
      return res;
    } catch (err) {
      this.clearToken();
      throw err;
    }
  }

  async getSites(): Promise<SiteListItem[]> {
    const res = await this.request<GetSitesResponse>('/api/sites', {
      method: 'GET',
    });
    return res.sites || [];
  }

  async crawlSite(handle: string, signal: AbortSignal): Promise<SiteListItem> {
    const response = await this.request<{ config?: SiteListItem }>('/api/crawl', {
      method: 'POST',
      body: JSON.stringify({ handle }),
      signal,
    });
    if (!response?.config?.projectId || !response.config.business) {
      throw new ApiError(502, 'سرور اطلاعات سایت را برنگرداند.');
    }
    return response.config;
  }

  async publishSite(projectId: string): Promise<{ publicUrl: string; site: SiteListItem }> {
    return this.request(`/api/sites/${encodeURIComponent(projectId)}/publish`, {
      method: 'POST',
    });
  }

  assetUrl(asset?: string): string | undefined {
    return asset?.startsWith('/storage/sites/') ? `${this.baseUrl}${asset}` : asset;
  }

  async getSite(idOrHandle: string): Promise<SiteListItem> {
    return this.request<SiteListItem>(`/api/sites/${encodeURIComponent(idOrHandle)}`, {
      method: 'GET',
    });
  }

  async updateSite(idOrHandle: string, config: any): Promise<{ success: boolean; config: any }> {
    return this.request<{ success: boolean; config: any }>(
      `/api/sites/${encodeURIComponent(idOrHandle)}`,
      {
        method: 'PUT',
        body: JSON.stringify(config),
      }
    );
  }

  async deleteSite(idOrHandle: string): Promise<{ success: boolean }> {
    return this.request<{ success: boolean }>(`/api/sites/${encodeURIComponent(idOrHandle)}`, {
      method: 'DELETE',
    });
  }

  async claimSite(handleOrId: string): Promise<ClaimSiteResponse> {
    return this.request<ClaimSiteResponse>('/api/sites/claim', {
      method: 'POST',
      body: JSON.stringify({ handle: handleOrId }),
    });
  }
}

/**
 * Maps a paletteId string to one of the 4 Studio palette keys
 */
export function mapPaletteToKey(paletteId?: string): 'emerald' | 'crimson' | 'ochre' | 'navy' {
  if (!paletteId) return 'emerald';
  const lower = paletteId.toLowerCase();
  if (lower.includes('crimson') || lower.includes('یاقوت')) return 'crimson';
  if (lower.includes('ochre') || lower.includes('amber') || lower.includes('کهربا')) return 'ochre';
  if (lower.includes('navy') || lower.includes('سورمه')) return 'navy';
  return 'emerald';
}

/**
 * Converts a backend SiteListItem (SiteProjectConfig shape) to frontend SiteData
 */
export function projectToSiteData(project: SiteListItem): SiteData {
  const paletteKey = mapPaletteToKey(project.design?.paletteId);
  const themeColor =
    project.design?.tokens?.['--color-primary'] ||
    (paletteKey === 'crimson'
      ? '#BA1A1A'
      : paletteKey === 'ochre'
      ? '#814400'
      : paletteKey === 'navy'
      ? '#0F2B38'
      : '#0E7A5F');

  const domain =
    (project.publish?.status === 'live' ? project.publish?.customDomain : null) ||
    (project.publish?.subdomain ? `${project.publish.subdomain}.pwacreat.ir` : `${project.business?.handle || 'site'}.pwacreat.ir`);

  const items: CatalogItem[] = (project.business?.services || []).map((s, idx) => ({
    id: s.id || `item-${idx + 1}`,
    title: s.title || `خدمت ${idx + 1}`,
    description: s.description || '',
    price: s.price ?? null,
    category: s.category || 'خدمات',
    badge: s.badge || undefined,
    image: api.assetUrl(s.image),
  }));

  const sectionEnabled = (key: string) => project.sectionsOrder?.find((section) => section.key === key)?.enabled ?? true;

  return {
    id: project.projectId || project.id || `site-${project.business?.handle}`,
    handle: project.business?.handle || '',
    title: project.business?.name || `کسب‌وکار @${project.business?.handle}`,
    bio: project.business?.tagline || project.business?.description || project.business?.about || '',
    about: project.business?.about,
    logo: api.assetUrl(project.business?.logo),
    publicUrl: project.publish?.publicUrl || undefined,
    template: project.design?.template === 'minimal' ? 'minimal' : project.design?.template === 'modern' ? 'catalog' : 'editorial',
    sections: {
      hero: sectionEnabled('hero'),
      menu: sectionEnabled('services'),
      contact: sectionEnabled('contact'),
      about: Boolean(project.business?.about),
    },
    domain,
    address: project.business?.addresses?.[0]?.text || '',
    phone: project.business?.phones?.[0] || '',
    themeColor,
    paletteKey,
    isSample: false,
    createdAt: project.createdAt || new Date().toISOString(),
    items,
  };
}

export function applySiteEdits(project: SiteListItem, site: SiteData): SiteListItem {
  const visibility: Record<string, boolean> = site.sections
    ? { hero: site.sections.hero, services: site.sections.menu, contact: site.sections.contact }
    : {};
  const templates = { editorial: 'classic', minimal: 'minimal', catalog: 'modern' };
  return {
    ...project,
    business: {
      ...project.business,
      name: site.title,
      tagline: site.bio,
    },
    design: {
      ...project.design,
      template: site.template ? templates[site.template] : project.design?.template,
      tokens: { ...project.design?.tokens, '--color-primary': site.themeColor },
    },
    sectionsOrder: project.sectionsOrder?.map((section) => ({
      ...section,
      enabled: visibility[section.key] ?? section.enabled,
    })),
  };
}

export const api = new ApiClient();
