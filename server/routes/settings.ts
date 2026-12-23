import { Hono } from 'hono';
import { sql } from 'drizzle-orm';
import { db } from '../db';
import { siteSettings } from '../db/schema';
import { requireAdmin, type AdminEnv } from '../middleware/auth';
import { rateLimit } from '../middleware/rateLimit';
import { diffObjects, logAudit } from '../utils/audit';
import { sendTestEmail } from '../utils/email';
import { isValidEmail } from '../utils/validation';
import {
  getSiteSettings,
  invalidateSiteSettingsCache,
  pickPublicSiteSettings,
  validateSiteSettingsInput,
} from '../utils/siteSettings';

const settingsRoute = new Hono<AdminEnv>();

const testEmailLimiter = rateLimit({
  name: 'settings-test-email',
  limit: 3,
  windowSeconds: 10 * 60,
});

// GET /api/settings/public — safe subset for storefront (no admin emails / retention)
settingsRoute.get('/public', async (c) => {
  const bypass = c.req.query('_t') !== undefined;
  const current = await getSiteSettings({ bypassCache: bypass });
  if (bypass) {
    c.header('Cache-Control', 'no-store');
  } else {
    c.header('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=60');
  }
  return c.json(pickPublicSiteSettings(current));
});

// GET /api/settings — full settings (admin only)
settingsRoute.get('/', requireAdmin, async (c) => {
  const current = await getSiteSettings({ bypassCache: true });
  c.header('Cache-Control', 'no-store');
  return c.json(current);
});

const DIFF_FIELDS = [
  'whatsappNumber',
  'supportEmail',
  'salesNotificationEmail',
  'supportHours',
  'deliveryEtaLagos',
  'deliveryEtaOther',
  'announcementEnabled',
  'announcementText',
  'announcementLink',
  'announcementLinkLabel',
  'announcementStartsAt',
  'announcementEndsAt',
  'auditRetentionDays',
] as const;

// PUT /api/settings — upsert singleton settings row (admin only)
settingsRoute.put('/', requireAdmin, async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = validateSiteSettingsInput(body);
  if (parsed.ok === false) {
    return c.json({ error: parsed.error }, 400);
  }
  const v = parsed.value;
  const prev = await getSiteSettings({ bypassCache: true });
  const admin = c.get('admin');
  const now = new Date();

  const [saved] = await db
    .insert(siteSettings)
    .values({
      id: 1,
      ...v,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: siteSettings.id,
      set: {
        ...v,
        updatedAt: now,
      },
    })
    .returning();

  invalidateSiteSettingsCache();

  const nextSerialized = {
    id: saved.id,
    whatsappNumber: saved.whatsappNumber,
    supportEmail: saved.supportEmail,
    salesNotificationEmail: saved.salesNotificationEmail,
    supportHours: saved.supportHours,
    deliveryEtaLagos: saved.deliveryEtaLagos,
    deliveryEtaOther: saved.deliveryEtaOther,
    announcementEnabled: saved.announcementEnabled,
    announcementText: saved.announcementText,
    announcementLink: saved.announcementLink,
    announcementLinkLabel: saved.announcementLinkLabel,
    announcementStartsAt: saved.announcementStartsAt ? saved.announcementStartsAt.toISOString() : null,
    announcementEndsAt: saved.announcementEndsAt ? saved.announcementEndsAt.toISOString() : null,
    auditRetentionDays: saved.auditRetentionDays,
    updatedAt: saved.updatedAt ? saved.updatedAt.toISOString() : now.toISOString(),
  };

  const changes = diffObjects(
    prev as unknown as Record<string, unknown>,
    nextSerialized as unknown as Record<string, unknown>,
    [...DIFF_FIELDS],
  );

  await logAudit(c, {
    action: 'settings.updated',
    category: 'settings',
    actorType: 'admin',
    actorId: admin?.email ?? null,
    entityType: 'settings',
    entityId: '1',
    summary: `Updated site settings${changes ? ` (${Object.keys(changes).length} field(s))` : ''}`,
    metadata: changes ? { changes } : null,
  });

  return c.json(nextSerialized);
});

// GET /api/settings/integrations — read-only health check (never exposes secret values)
settingsRoute.get('/integrations', requireAdmin, async (c) => {
  let dbStatus: 'connected' | 'error' = 'error';
  let dbLatencyMs: number | null = null;
  let dbError: string | undefined;

  const startedAt = Date.now();
  try {
    await db.execute(sql`SELECT 1`);
    dbStatus = 'connected';
    dbLatencyMs = Date.now() - startedAt;
  } catch (err) {
    dbStatus = 'error';
    dbLatencyMs = Date.now() - startedAt;
    dbError = err instanceof Error ? err.message : 'Database unreachable';
  }

  const resendConfigured = Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL);
  const korapayConfigured = Boolean(process.env.KORAPAY_SECRET_KEY);
  const payazaConfigured = Boolean(process.env.PAYAZA_SECRET_KEY);
  const blobConfigured = Boolean(process.env.BLOB_READ_WRITE_TOKEN);
  const sheetsConfigured = Boolean(process.env.SHEETS_WEBHOOK_URL || process.env.VITE_SHEETS_WEBHOOK_URL);
  const twilioConfigured = Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_PHONE_NUMBER,
  );

  c.header('Cache-Control', 'no-store');
  return c.json({
    checkedAt: new Date().toISOString(),
    integrations: [
      {
        key: 'database',
        name: 'Neon PostgreSQL',
        category: 'Database',
        status: dbStatus,
        latencyMs: dbLatencyMs,
        detail: dbStatus === 'connected' ? 'Live query succeeded' : dbError ?? 'Connection failed',
      },
      {
        key: 'resend',
        name: 'Resend Email',
        category: 'Notifications & 2FA',
        status: resendConfigured ? 'configured' : 'missing',
        detail: resendConfigured
          ? `Sender: ${process.env.RESEND_FROM_EMAIL}`
          : 'Missing RESEND_API_KEY or RESEND_FROM_EMAIL',
      },
      {
        key: 'korapay',
        name: 'KoraPay',
        category: 'Payments',
        status: korapayConfigured ? 'configured' : 'missing',
        detail: korapayConfigured ? 'API credentials configured' : 'Missing KORAPAY_SECRET_KEY',
      },
      {
        key: 'payaza',
        name: 'Payaza',
        category: 'Payments',
        status: payazaConfigured ? 'configured' : 'missing',
        detail: payazaConfigured ? 'API credentials configured' : 'Missing PAYAZA_SECRET_KEY',
      },
      {
        key: 'vercelBlob',
        name: 'Vercel Blob',
        category: 'Media Storage',
        status: blobConfigured ? 'configured' : 'missing',
        detail: blobConfigured ? 'Read/write token configured' : 'Missing BLOB_READ_WRITE_TOKEN',
      },
      {
        key: 'googleSheets',
        name: 'Google Sheets Sync',
        category: 'Backups & Ops',
        status: sheetsConfigured ? 'configured' : 'missing',
        detail: sheetsConfigured ? 'Webhook URL configured' : 'Missing SHEETS_WEBHOOK_URL',
      },
      {
        key: 'twilio',
        name: 'Twilio SMS',
        category: 'SMS 2FA (Optional)',
        status: twilioConfigured ? 'configured' : 'missing',
        detail: twilioConfigured ? 'Account credentials configured' : 'Optional — SMS 2FA disabled',
      },
    ],
  });
});

// POST /api/settings/test-email — sends a test email via Resend
settingsRoute.post('/test-email', requireAdmin, testEmailLimiter, async (c) => {
  const admin = c.get('admin');
  const body = (await c.req.json().catch(() => null)) as { to?: unknown } | null;
  const candidate =
    typeof body?.to === 'string' && body.to.trim() ? body.to.trim().toLowerCase() : admin?.email;

  if (!candidate || !isValidEmail(candidate)) {
    return c.json({ ok: false, error: 'Please enter a valid recipient email address.' }, 400);
  }

  const result = await sendTestEmail(candidate);

  await logAudit(c, {
    action: 'settings.test_email',
    category: 'settings',
    severity: result.ok ? 'info' : 'warning',
    actorType: 'admin',
    actorId: admin?.email ?? null,
    entityType: 'settings',
    entityId: 'resend',
    summary: result.ok
      ? `Sent test email to ${candidate}`
      : `Test email to ${candidate} failed`,
    metadata: result.ok ? { to: candidate } : { to: candidate, reason: result.error ?? 'Unknown error' },
  });

  if (!result.ok) {
    return c.json({ ok: false, sentTo: candidate, error: result.error }, 502);
  }
  return c.json({ ok: true, sentTo: candidate });
});

export default settingsRoute;
