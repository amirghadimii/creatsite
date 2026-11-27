import crypto from 'node:crypto';

const OTP_SECRET_SALT = process.env.OTP_SECRET_SALT || 'instasite_otp_salt_v1';
const SESSION_SECRET_SALT = process.env.SESSION_SECRET_SALT || 'instasite_session_salt_v1';

/**
 * Generates a cryptographically random 6-digit OTP code (100000..999999).
 */
export function generateOtpCode(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

/**
 * Computes a SHA-256 hash of a secret with an optional salt.
 */
export function hashSecret(secret: string, salt: string = 'instasite_generic_salt'): string {
  return crypto.createHash('sha256').update(`${salt}:${secret}`).digest('hex');
}

/**
 * Computes a secure hash of the 6-digit OTP code salted with the recipient's phone number.
 */
export function hashOtpCode(code: string, phone: string): string {
  return hashSecret(code, `${OTP_SECRET_SALT}:${phone}`);
}

/**
 * Generates a cryptographically secure random session token (64 hex characters).
 */
export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Computes the SHA-256 hash of a session token for storage at rest.
 */
export function hashSessionToken(token: string): string {
  return hashSecret(token, SESSION_SECRET_SALT);
}
