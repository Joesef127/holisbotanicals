export const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,15}$/;
export const NG_PHONE_REGEX = /^(\+234|0)[789][01]\d{8}$/;

export function isValidEmail(email: unknown): email is string {
  return typeof email === 'string' && email.length <= 255 && EMAIL_REGEX.test(email.trim());
}

export function isValidNgPhone(phone: unknown): phone is string {
  return typeof phone === 'string' && NG_PHONE_REGEX.test(phone.replace(/[\s-]/g, ''));
}

/** Parse a delete body: requires non-empty ids array or explicit { clearAll: true }. */
export function parseDeleteBody(
  body: unknown,
): { ok: true; ids: number[] | null } | { ok: false } {
  if (!body || typeof body !== 'object') return { ok: false };
  const b = body as { ids?: unknown; clearAll?: unknown };
  if (Array.isArray(b.ids)) {
    if (b.ids.length === 0 || !b.ids.every((n) => Number.isInteger(n))) return { ok: false };
    return { ok: true, ids: b.ids as number[] };
  }
  if (b.clearAll === true) return { ok: true, ids: null };
  return { ok: false };
}

/** Parse ?page & ?limit (default 50, max 200). */
export function parsePagination(pageQ?: string, limitQ?: string) {
  const page = Math.max(1, parseInt(pageQ ?? '1', 10) || 1);
  const limit = Math.min(200, Math.max(1, parseInt(limitQ ?? '50', 10) || 50));
  return { page, limit, offset: (page - 1) * limit };
}

import { timingSafeEqual } from 'node:crypto';

/** Length-safe constant-time string comparison. */
export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}
