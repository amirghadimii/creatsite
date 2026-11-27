import type {
  CustomDomainConfig,
  CustomDomainDnsRecord,
  CustomDomainStatus,
  SiteProjectConfig,
} from '@instasite/shared';

export type { CustomDomainConfig, CustomDomainDnsRecord, CustomDomainStatus };

export interface DomainValidationResult {
  valid: boolean;
  normalized?: string;
  isApex?: boolean;
  hostLabel?: string;
  error?: string;
}

export interface DnsRequirementsResult {
  configured: boolean;
  message?: string;
  records: CustomDomainDnsRecord[];
  serverTarget: {
    cnameTarget?: string;
    aIp?: string;
  };
}

export interface DnsResolver {
  resolveCname(domain: string): Promise<string[]>;
  resolve4(domain: string): Promise<string[]>;
}

export interface DomainCheckResult {
  domain: string;
  status: 'connected' | 'pending_dns';
  matched: boolean;
  matchType?: 'CNAME' | 'A';
  matchedTarget?: string;
  configuredTarget: {
    cnameTarget?: string;
    aIp?: string;
    isConfigured: boolean;
  };
  actualDns: {
    cnameRecords: string[];
    aRecords: string[];
    error?: string;
  };
  message: string;
  checkedAt: string;
}

export interface ConnectCustomDomainParams {
  handle: string;
  domain: string;
  storageDir?: string;
  env?: Record<string, string | undefined>;
}

export interface ConnectCustomDomainResult {
  success: boolean;
  handle: string;
  domain: string;
  status: CustomDomainStatus;
  version: number;
  dnsRequirements: DnsRequirementsResult;
  config: SiteProjectConfig;
}

export interface VerifyCustomDomainParams {
  handle: string;
  storageDir?: string;
  env?: Record<string, string | undefined>;
  resolver?: DnsResolver;
}

export interface VerifyCustomDomainResult {
  handle: string;
  domain: string | null;
  previousStatus: CustomDomainStatus;
  currentStatus: CustomDomainStatus;
  checkResult: DomainCheckResult;
  versionUpdated: boolean;
  version?: number;
}
