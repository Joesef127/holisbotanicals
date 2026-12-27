import crypto from 'crypto';
import { clientIp } from '../middleware/rateLimit';

function getIpHashKey(): Buffer | null {
  const dedicatedSecret = process.env.IP_HASH_SECRET?.trim();
  if (dedicatedSecret) {
    return Buffer.from(dedicatedSecret, 'utf8');
  }

  const jwtSecret = process.env.JWT_SECRET?.trim();
  if (jwtSecret) {
    return crypto
      .createHmac('sha256', jwtSecret)
      .update('ip-address-hash-v1')
      .digest();
  }

  return null;
}

/**
 * Computes a keyed HMAC-SHA256 hex digest (64 chars) of an IP address so
 * repeated requests can be correlated without storing readable IPs.
 * Returns null if the IP is missing/unknown or no secret key is configured.
 */
export function hashIpAddress(rawIp: string | null | undefined): string | null {
  if (!rawIp) return null;
  const trimmed = rawIp.trim().toLowerCase();
  if (!trimmed || trimmed === 'unknown') return null;

  const normalized = trimmed.startsWith('::ffff:') ? trimmed.slice(7) : trimmed;
  const key = getIpHashKey();
  if (!key) return null;

  return crypto.createHmac('sha256', key).update(normalized).digest('hex');
}

export function isAlreadyHashedIp(value: string | null | undefined): boolean {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
}

export function hashClientIp(
  c: { req: { header: (n: string) => string | undefined } } | null | undefined,
): string | null {
  if (!c) return null;
  return hashIpAddress(clientIp(c));
}
