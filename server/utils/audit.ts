import type { Context } from 'hono';
import { db } from '../db';
import { auditLogs } from '../db/schema';
import { clientIp } from '../middleware/rateLimit';

export type AuditCategory =
  | 'auth'
  | 'package'
  | 'testimonial'
  | 'blog'
  | 'order'
  | 'payment'
  | 'lead'
  | 'settings';

export type AuditSeverity = 'info' | 'warning' | 'critical';
export type AuditActorType = 'admin' | 'customer' | 'webhook' | 'system';

export interface AuditEntryInput {
  action: string;
  category: AuditCategory;
  severity?: AuditSeverity;
  actorType: AuditActorType;
  actorId?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  summary: string;
  metadata?: Record<string, unknown> | null;
}

const SENSITIVE_KEY_RE =
  /password|secret|token|otp|code|hash|authorization|cookie|challenge/i;

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (depth > 5) return '[truncated]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return value.length > 500 ? `${value.slice(0, 500)}…` : value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) {
    return value.slice(0, 25).map((item) => sanitizeValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = sanitizeValue(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

export function sanitizeMetadata(
  metadata?: Record<string, unknown> | null,
): Record<string, unknown> | null {
  if (!metadata || typeof metadata !== 'object') return null;
  return sanitizeValue(metadata, 0) as Record<string, unknown>;
}

export function diffObjects(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown> | null | undefined,
  keys: readonly string[],
): Record<string, { from: unknown; to: unknown }> | null {
  if (!before || !after) return null;
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  for (const key of keys) {
    const fromVal = before[key] ?? null;
    const toVal = after[key] ?? null;
    if (JSON.stringify(fromVal) !== JSON.stringify(toVal)) {
      changes[key] = {
        from: sanitizeValue(fromVal, 1),
        to: sanitizeValue(toVal, 1),
      };
    }
  }
  return Object.keys(changes).length > 0 ? changes : null;
}

/**
 * Append-only, fail-safe audit logger. Never throws so logging issues cannot
 * break checkout, payments, auth, or admin mutations.
 */
export async function logAudit(
  c: Context | null,
  entry: AuditEntryInput,
): Promise<void> {
  try {
    const adminPayload = (c as unknown as { get?: (k: string) => unknown } | null)?.get?.(
      'admin',
    ) as { email?: string } | undefined;

    const actorId =
      entry.actorId !== undefined
        ? entry.actorId
        : entry.actorType === 'admin'
          ? (adminPayload?.email ?? null)
          : null;

    const ipAddress = c ? clientIp(c).slice(0, 64) : null;
    const userAgent = c?.req?.header('user-agent')?.slice(0, 500) ?? null;

    await db.insert(auditLogs).values({
      action: entry.action.slice(0, 100),
      category: entry.category,
      severity: entry.severity ?? 'info',
      actorType: entry.actorType,
      actorId: actorId ? String(actorId).slice(0, 255) : null,
      entityType: entry.entityType ? entry.entityType.slice(0, 50) : null,
      entityId: entry.entityId ? String(entry.entityId).slice(0, 120) : null,
      summary: entry.summary,
      metadata: sanitizeMetadata(entry.metadata),
      ipAddress,
      userAgent,
    });
  } catch (err) {
    console.error('[audit] Failed to persist audit log:', err);
  }
}
