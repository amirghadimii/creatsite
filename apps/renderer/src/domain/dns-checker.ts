import dns from 'node:dns';
import dnsPromises from 'node:dns/promises';
import { validateDomain } from './validator.js';
import type {
  CustomDomainDnsRecord,
  DnsRequirementsResult,
  DnsResolver,
  DomainCheckResult,
} from './types.js';

/**
 * Ensures Node's c-ares DNS resolver has working nameservers.
 * On Windows, if a proxy or VPN leaves only loopback (127.0.0.1) without port 53 listening,
 * c-ares will hang on resolve* calls. In that case we configure public DNS fallbacks.
 */
function ensureHealthyDnsServers() {
  try {
    const servers = dns.getServers();
    const isOnlyLoopback =
      servers.length === 0 ||
      (servers.length === 1 && (servers[0] === '127.0.0.1' || servers[0] === '::1'));
    if (isOnlyLoopback) {
      const customServers =
        process.env.DNS_SERVERS?.split(',').map((s) => s.trim()).filter(Boolean) || [
          '1.1.1.1',
          '8.8.8.8',
        ];
      dns.setServers(customServers);
    }
  } catch {
    // ignore
  }
}

/**
 * Default DNS resolver using Node.js promises API (resolveCname + resolve4 / lookup).
 * Gracefully handles ENODATA, ENOTFOUND, and NXDOMAIN by returning empty arrays.
 */
export const defaultDnsResolver: DnsResolver = {
  async resolveCname(domain: string): Promise<string[]> {
    ensureHealthyDnsServers();
    try {
      return await dnsPromises.resolveCname(domain);
    } catch (err: any) {
      if (
        err.code === 'ENODATA' ||
        err.code === 'ENOTFOUND' ||
        err.code === 'NXDOMAIN' ||
        err.code === 'EREFUSED' ||
        err.code === 'ETIMEOUT'
      ) {
        return [];
      }
      throw err;
    }
  },
  async resolve4(domain: string): Promise<string[]> {
    ensureHealthyDnsServers();
    // 1. Try resolve4 via c-ares
    try {
      const ips = await dnsPromises.resolve4(domain);
      if (ips && ips.length > 0) return ips;
    } catch (err: any) {
      if (
        err.code !== 'ENODATA' &&
        err.code !== 'ENOTFOUND' &&
        err.code !== 'NXDOMAIN' &&
        err.code !== 'EREFUSED' &&
        err.code !== 'ETIMEOUT'
      ) {
        throw err;
      }
    }

    // 2. Fallback to OS system resolver (getaddrinfo via dns.lookup)
    try {
      const results = await dnsPromises.lookup(domain, { all: true, family: 4 });
      return results.map((r) => r.address);
    } catch (err: any) {
      if (err.code === 'ENOTFOUND' || err.code === 'NXDOMAIN') {
        return [];
      }
      return [];
    }
  },
};

/**
 * Computes the exact DNS records the owner must configure.
 * Reads CUSTOM_DOMAIN_CNAME_TARGET and CUSTOM_DOMAIN_A_IP from env.
 * If neither is configured, returns configured: false with plain explanation ('server target not configured yet — Phase 6').
 * NEVER hardcodes a fake IP or hostname.
 */
export function computeDnsRequirements(
  domainInput: string,
  env?: Record<string, string | undefined>
): DnsRequirementsResult {
  const validation = validateDomain(domainInput);
  if (!validation.valid || !validation.normalized) {
    throw new Error(validation.error || 'Invalid domain name');
  }

  const activeEnv = env || process.env;
  const cnameTarget = activeEnv.CUSTOM_DOMAIN_CNAME_TARGET?.trim() || undefined;
  const aIp = activeEnv.CUSTOM_DOMAIN_A_IP?.trim() || undefined;

  const isConfigured = Boolean(cnameTarget || aIp);

  if (!isConfigured) {
    return {
      configured: false,
      message: 'server target not configured yet — Phase 6',
      records: [],
      serverTarget: {},
    };
  }

  const records: CustomDomainDnsRecord[] = [];
  const { isApex, hostLabel } = validation;

  if (isApex) {
    // Apex domain (e.g. appwebino.ir): standard DNS requires A record for @
    if (aIp) {
      records.push({
        type: 'A',
        host: '@',
        target: aIp,
        ttl: 3600,
      });
    }
    // If CNAME target is configured, add CNAME for www subdomain (or @ for ANAME/CNAME-flattening DNS providers)
    if (cnameTarget) {
      if (!aIp) {
        // When no A record is provided, CNAME is suggested for @ (flattening/ALIAS)
        records.push({
          type: 'CNAME',
          host: '@',
          target: cnameTarget,
          ttl: 3600,
        });
      } else {
        records.push({
          type: 'CNAME',
          host: 'www',
          target: cnameTarget,
          ttl: 3600,
        });
      }
    }
  } else {
    // Subdomain (e.g. site.appwebino.ir): uses CNAME
    if (cnameTarget) {
      records.push({
        type: 'CNAME',
        host: hostLabel || '@',
        target: cnameTarget,
        ttl: 3600,
      });
    } else if (aIp) {
      records.push({
        type: 'A',
        host: hostLabel || '@',
        target: aIp,
        ttl: 3600,
      });
    }
  }

  return {
    configured: true,
    records,
    serverTarget: {
      cnameTarget,
      aIp,
    },
  };
}

export interface CheckDomainOptions {
  env?: Record<string, string | undefined>;
  resolver?: DnsResolver;
}

/**
 * Performs a REAL DNS lookup for the domain and compares against the configured server targets.
 * Returns 'connected' only when DNS actually points at the target.
 * Otherwise returns 'pending_dns' with what was actually found.
 * Never fabricates fake 'connected' states.
 */
export async function checkDomainDns(
  domainInput: string,
  options?: CheckDomainOptions
): Promise<DomainCheckResult> {
  const validation = validateDomain(domainInput);
  if (!validation.valid || !validation.normalized) {
    return {
      domain: domainInput,
      status: 'pending_dns',
      matched: false,
      configuredTarget: { isConfigured: false },
      actualDns: { cnameRecords: [], aRecords: [], error: validation.error },
      message: validation.error || 'Invalid domain format',
      checkedAt: new Date().toISOString(),
    };
  }

  const normalizedDomain = validation.normalized;
  const activeEnv = options?.env || process.env;
  const cnameTarget = activeEnv.CUSTOM_DOMAIN_CNAME_TARGET?.trim() || undefined;
  const aIp = activeEnv.CUSTOM_DOMAIN_A_IP?.trim() || undefined;
  const isConfigured = Boolean(cnameTarget || aIp);

  const resolver = options?.resolver || defaultDnsResolver;

  let cnameRecords: string[] = [];
  let aRecords: string[] = [];
  let lookupError: string | undefined;

  try {
    const [cnames, ips] = await Promise.all([
      resolver.resolveCname(normalizedDomain).catch((err: any) => {
        if (
          err.code === 'ENODATA' ||
          err.code === 'ENOTFOUND' ||
          err.code === 'NXDOMAIN' ||
          err.code === 'EREFUSED'
        ) {
          return [];
        }
        lookupError = err.message || String(err);
        return [];
      }),
      resolver.resolve4(normalizedDomain).catch((err: any) => {
        if (
          err.code === 'ENODATA' ||
          err.code === 'ENOTFOUND' ||
          err.code === 'NXDOMAIN' ||
          err.code === 'EREFUSED'
        ) {
          return [];
        }
        lookupError = lookupError || err.message || String(err);
        return [];
      }),
    ]);
    cnameRecords = cnames;
    aRecords = ips;
  } catch (err: any) {
    lookupError = err.message || String(err);
  }

  // If server targets are not configured, DNS verification cannot succeed
  if (!isConfigured) {
    return {
      domain: normalizedDomain,
      status: 'pending_dns',
      matched: false,
      configuredTarget: { isConfigured: false },
      actualDns: { cnameRecords, aRecords, error: lookupError },
      message: 'server target not configured yet — Phase 6',
      checkedAt: new Date().toISOString(),
    };
  }

  // Check CNAME match (case-insensitive, ignore trailing dots)
  let matched = false;
  let matchType: 'CNAME' | 'A' | undefined;
  let matchedTarget: string | undefined;

  if (cnameTarget) {
    const cleanTarget = cnameTarget.toLowerCase().replace(/\.+$/, '');
    const foundMatch = cnameRecords.some(
      (r) => r.toLowerCase().replace(/\.+$/, '') === cleanTarget
    );
    if (foundMatch) {
      matched = true;
      matchType = 'CNAME';
      matchedTarget = cnameTarget;
    }
  }

  // Check A record match
  if (!matched && aIp) {
    const foundIp = aRecords.includes(aIp);
    if (foundIp) {
      matched = true;
      matchType = 'A';
      matchedTarget = aIp;
    }
  }

  const checkedAt = new Date().toISOString();

  if (matched) {
    return {
      domain: normalizedDomain,
      status: 'connected',
      matched: true,
      matchType,
      matchedTarget,
      configuredTarget: { cnameTarget, aIp, isConfigured: true },
      actualDns: { cnameRecords, aRecords },
      message: `DNS correctly configured and pointing to server target (${matchType}: ${matchedTarget})`,
      checkedAt,
    };
  }

  // Pending / Not matching
  let mismatchReason = 'DNS records do not match the required server target.';
  if (cnameRecords.length === 0 && aRecords.length === 0) {
    mismatchReason = lookupError
      ? `DNS lookup failed (${lookupError}). No records found.`
      : 'No DNS records (CNAME or A) found for this domain yet.';
  } else {
    const foundDesc = [
      cnameRecords.length > 0 ? `CNAME: [${cnameRecords.join(', ')}]` : null,
      aRecords.length > 0 ? `A: [${aRecords.join(', ')}]` : null,
    ]
      .filter(Boolean)
      .join(', ');
    mismatchReason = `DNS is pointing elsewhere. Found ${foundDesc}.`;
  }

  return {
    domain: normalizedDomain,
    status: 'pending_dns',
    matched: false,
    configuredTarget: { cnameTarget, aIp, isConfigured: true },
    actualDns: { cnameRecords, aRecords, error: lookupError },
    message: mismatchReason,
    checkedAt,
  };
}
