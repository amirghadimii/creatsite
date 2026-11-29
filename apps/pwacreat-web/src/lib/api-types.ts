export interface ApiUser {
  id: string;
  phone: string;
}

export interface SessionResponse {
  authenticated: boolean;
  user?: ApiUser;
}

export interface RequestOtpResponse {
  success: boolean;
  message: string;
  expiresInSeconds?: number;
}

export interface VerifyOtpResponse {
  success: boolean;
  token: string;
  user: ApiUser;
}

export interface SiteServiceItem {
  id?: string;
  title: string;
  description?: string;
  price?: number | null;
  category?: string;
  badge?: string;
  image?: string;
}

export interface SiteBusiness {
  handle: string;
  name: string;
  tagline?: string;
  about?: string;
  description?: string;
  phones?: string[];
  whatsapp?: string | null;
  addresses?: { branch: string; text: string }[];
  services?: SiteServiceItem[];
  socials?: Record<string, string>;
  logo?: string;
  heroImage?: string;
  gallery?: string[];
  [key: string]: any;
}

export interface SitePublish {
  subdomain: string;
  customDomain?: string | null;
  status: 'draft' | 'live';
  publicUrl?: string | null;
  ownerPhone?: string | null;
  consentAcceptedAt?: string | null;
  updatedAt?: string;
  [key: string]: any;
}

export interface SiteDesign {
  template?: 'classic' | 'modern' | 'minimal' | 'custom' | string;
  paletteId?: string;
  tokens?: Record<string, string>;
  [key: string]: any;
}

export interface SiteListItem {
  id?: string;
  projectId: string;
  business: SiteBusiness;
  publish: SitePublish;
  design?: SiteDesign;
  sectionsOrder?: { key: string; enabled: boolean; label?: string }[];
  ownerUserId?: string | null;
  tier?: 'fast' | 'custom';
  createdAt?: string;
  updatedAt?: string;
  [key: string]: any;
}

export interface GetSitesResponse {
  sites: SiteListItem[];
}

export interface ClaimSiteResponse {
  success: boolean;
  message: string;
  site: SiteListItem;
}

export interface ApiErrorResponse {
  error?: string;
  message?: string;
  retryAfter?: number;
  remainingAttempts?: number;
}
