import fsp from 'node:fs/promises';
import fs from 'node:fs';
import path from 'node:path';
import type { CustomDomainConfig, SiteProjectConfig } from '@instasite/shared';
import { VersionStore, type SiteConfigWithMeta } from '@instasite/crawler';
import { resolveSitesStorageDir } from '../lib/config-loader.js';
import { validateDomain } from './validator.js';
import { computeDnsRequirements, checkDomainDns } from './dns-checker.js';
import type {
  ConnectCustomDomainParams,
  ConnectCustomDomainResult,
  VerifyCustomDomainParams,
  VerifyCustomDomainResult,
} from './types.js';

/**
 * Sanitizes a handle string (e.g. "@appwebino" → "appwebino").
 */
function cleanHandle(handle: string): string {
  return handle.trim().replace(/^@/, '').toLowerCase();
}

/**
 * Connect flow:
 * 1. Validates handle and domain format.
 * 2. Computes the EXACT required DNS records from server configuration (env).
 *    If env is not configured, explains ('server target not configured yet — Phase 6')
 *    without inventing fake IPs.
 * 3. Sets customDomain status to 'pending_dns'.
 * 4. Persists the change as a NEW immutable version via VersionStore.
 */
export async function connectCustomDomain(
  params: ConnectCustomDomainParams
): Promise<ConnectCustomDomainResult> {
  const handle = cleanHandle(params.handle);
  if (!handle) {
    throw new Error('A valid handle is required to connect a custom domain.');
  }

  // 1. Validate domain format
  const validation = validateDomain(params.domain);
  if (!validation.valid || !validation.normalized) {
    throw new Error(validation.error || `Invalid domain format: "${params.domain}"`);
  }
  const normalizedDomain = validation.normalized;

  // 2. Compute DNS requirements from server configuration
  const dnsRequirements = computeDnsRequirements(normalizedDomain, params.env);

  // 3. Resolve storage location and load existing config
  const baseDir = resolveSitesStorageDir(params.storageDir);
  const siteDir = path.join(baseDir, handle);
  const siteConfigPath = path.join(siteDir, 'site-config.json');

  if (!fs.existsSync(siteConfigPath)) {
    throw new Error(`Site configuration not found for handle "${handle}" at ${siteConfigPath}.`);
  }

  const rawConfig = await fsp.readFile(siteConfigPath, 'utf8');
  const existingParsed = JSON.parse(rawConfig);

  const rawSiteConfig: SiteProjectConfig = existingParsed.config || (existingParsed.projectId ? existingParsed : null);
  if (!rawSiteConfig) {
    throw new Error(`Invalid site configuration data for handle "${handle}".`);
  }

  // Clone config to avoid accidental side-effects
  const updatedConfig: SiteProjectConfig = JSON.parse(JSON.stringify(rawSiteConfig));

  // 4. Update customDomain fields
  const requestedAt = new Date().toISOString();
  const customDomainRecord: CustomDomainConfig = {
    domain: normalizedDomain,
    status: 'pending_dns',
    requestedAt,
    lastCheckedAt: null,
    dnsRecordsShown: dnsRequirements.records,
  };

  updatedConfig.customDomain = customDomainRecord;
  updatedConfig.publish = {
    ...updatedConfig.publish,
    mode: 'custom-domain',
    customDomain: normalizedDomain,
    customDomainConfig: customDomainRecord,
  };

  // 5. Persist through VersionStore as a new immutable version
  const versionStore = new VersionStore(baseDir);

  const siteConfigWithMeta: SiteConfigWithMeta = {
    config: updatedConfig,
    sourceHandle: existingParsed.sourceHandle || handle,
    fetchedAt: existingParsed.fetchedAt || requestedAt,
    isDemo: false,
    summary: existingParsed.summary || {
      name: updatedConfig.business.name,
      serviceCount: updatedConfig.business.services?.length || 0,
      galleryCount: updatedConfig.business.gallery?.length || 0,
      phonesFound: updatedConfig.business.phones?.length || 0,
      hasWhatsapp: Boolean(updatedConfig.business.whatsapp),
      externalUrl: normalizedDomain,
      highlightCount: 0,
      postCount: updatedConfig.business.services?.length || 0,
    },
  };

  const versionRecord = await versionStore.saveVersion({
    handle,
    siteConfig: siteConfigWithMeta,
    changeSummary: `Configure custom domain "${normalizedDomain}" (pending DNS verification)`,
    action: 'manual_edit',
  });

  // Keep root storage/sites in sync if it is a different directory
  const rootDirCandidate = path.resolve(process.cwd(), 'storage/sites');
  if (fs.existsSync(rootDirCandidate) && path.resolve(baseDir) !== rootDirCandidate) {
    const rootSiteConfigPath = path.join(rootDirCandidate, handle, 'site-config.json');
    if (fs.existsSync(rootSiteConfigPath)) {
      try {
        const rootRaw = await fsp.readFile(rootSiteConfigPath, 'utf8');
        const rootParsed = JSON.parse(rootRaw);
        const updatedRoot = {
          ...rootParsed,
          config: updatedConfig,
          currentVersion: versionRecord.versionMeta.version,
          versionMeta: versionRecord.versionMeta,
        };
        await fsp.writeFile(rootSiteConfigPath, JSON.stringify(updatedRoot, null, 2), 'utf8');
      } catch {
        // non-critical sync
      }
    }
  }

  return {
    success: true,
    handle,
    domain: normalizedDomain,
    status: 'pending_dns',
    version: versionRecord.versionMeta.version,
    dnsRequirements,
    config: updatedConfig,
  };
}

/**
 * Checks DNS status of a site's custom domain against real DNS records.
 * If status changes to 'connected', writes a new immutable version.
 * If status is unchanged, updates lastCheckedAt in site-config.json.
 */
export async function verifyAndUpdateCustomDomain(
  params: VerifyCustomDomainParams
): Promise<VerifyCustomDomainResult> {
  const handle = cleanHandle(params.handle);
  const baseDir = resolveSitesStorageDir(params.storageDir);
  const siteDir = path.join(baseDir, handle);
  const siteConfigPath = path.join(siteDir, 'site-config.json');

  if (!fs.existsSync(siteConfigPath)) {
    throw new Error(`Site configuration not found for handle "${handle}".`);
  }

  const rawConfig = await fsp.readFile(siteConfigPath, 'utf8');
  const existingParsed = JSON.parse(rawConfig);
  const config: SiteProjectConfig = existingParsed.config || (existingParsed.projectId ? existingParsed : null);

  if (!config) {
    throw new Error(`Invalid site configuration data for handle "${handle}".`);
  }

  const customDomain = config.customDomain?.domain || config.publish?.customDomain;
  if (!customDomain) {
    return {
      handle,
      domain: null,
      previousStatus: 'not_set',
      currentStatus: 'not_set',
      checkResult: {
        domain: '',
        status: 'pending_dns',
        matched: false,
        configuredTarget: { isConfigured: false },
        actualDns: { cnameRecords: [], aRecords: [] },
        message: 'No custom domain configured for this site.',
        checkedAt: new Date().toISOString(),
      },
      versionUpdated: false,
      version: existingParsed.currentVersion,
    };
  }

  const previousStatus = config.customDomain?.status || 'pending_dns';

  // Perform DNS check
  const checkResult = await checkDomainDns(customDomain, {
    env: params.env,
    resolver: params.resolver,
  });

  const currentStatus = checkResult.status;
  const statusChanged = currentStatus !== previousStatus;

  // Update in-memory config
  if (!config.customDomain) {
    config.customDomain = {
      domain: customDomain,
      status: currentStatus,
      requestedAt: existingParsed.fetchedAt || new Date().toISOString(),
      lastCheckedAt: checkResult.checkedAt,
    };
  } else {
    config.customDomain.status = currentStatus;
    config.customDomain.lastCheckedAt = checkResult.checkedAt;
  }

  let finalVersion = existingParsed.currentVersion || 1;
  let versionUpdated = false;

  const versionStore = new VersionStore(baseDir);

  if (statusChanged && currentStatus === 'connected') {
    // Write new immutable version on successful connection!
    const siteConfigWithMeta: SiteConfigWithMeta = {
      config,
      sourceHandle: existingParsed.sourceHandle || handle,
      fetchedAt: existingParsed.fetchedAt || new Date().toISOString(),
      isDemo: false,
      summary: existingParsed.summary || {
        name: config.business.name,
        serviceCount: config.business.services?.length || 0,
        galleryCount: config.business.gallery?.length || 0,
        phonesFound: config.business.phones?.length || 0,
        hasWhatsapp: Boolean(config.business.whatsapp),
        externalUrl: customDomain,
        highlightCount: 0,
        postCount: config.business.services?.length || 0,
      },
    };

    const versionRecord = await versionStore.saveVersion({
      handle,
      siteConfig: siteConfigWithMeta,
      changeSummary: `Custom domain "${customDomain}" verified and connected`,
      action: 'manual_edit',
    });

    finalVersion = versionRecord.versionMeta.version;
    versionUpdated = true;
  } else {
    // Only update site-config.json lastCheckedAt without bumping immutable version
    const updatedPayload = {
      ...existingParsed,
      config,
    };
    await fsp.writeFile(siteConfigPath, JSON.stringify(updatedPayload, null, 2), 'utf8');
  }

  return {
    handle,
    domain: customDomain,
    previousStatus,
    currentStatus,
    checkResult,
    versionUpdated,
    version: finalVersion,
  };
}
