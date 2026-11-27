import type { DomainValidationResult } from './types.js';

// Common two-part ccTLDs where the apex domain has 3 labels (e.g. mybrand.co.ir)
const TWO_PART_CCTLDS = new Set([
  'co.ir',
  'com.ir',
  'org.ir',
  'net.ir',
  'gov.ir',
  'ac.ir',
  'id.ir',
  'sch.ir',
  'co.uk',
  'org.uk',
  'me.uk',
  'ltd.uk',
  'plc.uk',
  'com.au',
  'net.au',
  'org.au',
  'com.br',
  'com.tr',
]);

/**
 * Validates and normalizes a custom domain name.
 * Accepts: "example.com", "sub.domain.ir", "https://appwebino.ir/"
 * Normalizes to lowercase hostname without protocol/path/trailing dots.
 */
export function validateDomain(input: string): DomainValidationResult {
  if (!input || typeof input !== 'string') {
    return { valid: false, error: 'Domain name must be a non-empty string.' };
  }

  // 1. Strip protocol, path, port, spaces
  let cleaned = input.trim().toLowerCase();
  cleaned = cleaned.replace(/^https?:\/\//i, '');
  cleaned = cleaned.split('/')[0];
  cleaned = cleaned.split('?')[0];
  cleaned = cleaned.split('#')[0];
  cleaned = cleaned.split(':')[0];
  // Strip trailing dot if present (standard in DNS FQDNs)
  cleaned = cleaned.replace(/\.+$/, '');

  if (!cleaned) {
    return { valid: false, error: 'Domain name cannot be empty.' };
  }

  if (cleaned.length > 253) {
    return { valid: false, error: 'Domain name exceeds maximum length of 253 characters.' };
  }

  // Check for forbidden characters
  if (/[^a-z0-9.-]/.test(cleaned)) {
    return { valid: false, error: `Domain contains invalid characters: "${cleaned}". Only letters, digits, dots, and hyphens are allowed.` };
  }

  const labels = cleaned.split('.');
  if (labels.length < 2) {
    return { valid: false, error: `Invalid domain format: "${cleaned}". A valid domain must contain at least a name and a top-level domain (e.g. example.com).` };
  }

  // Validate each label
  for (let i = 0; i < labels.length; i++) {
    const label = labels[i];
    if (label.length === 0) {
      return { valid: false, error: `Domain "${cleaned}" contains consecutive dots or empty labels.` };
    }
    if (label.length > 63) {
      return { valid: false, error: `Domain label "${label}" exceeds maximum length of 63 characters.` };
    }
    if (label.startsWith('-') || label.endsWith('-')) {
      return { valid: false, error: `Domain label "${label}" cannot start or end with a hyphen.` };
    }
    if (!/^[a-z0-9-]+$/.test(label)) {
      return { valid: false, error: `Domain label "${label}" contains invalid characters.` };
    }
  }

  // Validate TLD (last label) - must be at least 2 chars and only letters
  const tld = labels[labels.length - 1];
  if (tld.length < 2 || !/^[a-z]+$/.test(tld)) {
    return { valid: false, error: `Top-level domain "${tld}" is invalid. TLDs must be at least 2 alphabetic characters.` };
  }

  // Determine if apex or subdomain
  const lastTwoLabels = labels.slice(-2).join('.');
  let isApex = false;
  let hostLabel = '@';

  if (TWO_PART_CCTLDS.has(lastTwoLabels)) {
    if (labels.length === 3) {
      isApex = true;
      hostLabel = '@';
    } else {
      isApex = false;
      hostLabel = labels.slice(0, -3).join('.');
    }
  } else {
    if (labels.length === 2) {
      isApex = true;
      hostLabel = '@';
    } else {
      isApex = false;
      hostLabel = labels.slice(0, -2).join('.');
    }
  }

  return {
    valid: true,
    normalized: cleaned,
    isApex,
    hostLabel,
  };
}
