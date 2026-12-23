import { eq } from 'drizzle-orm';
import { db } from '../db';
import { siteSettings } from '../db/schema';
import { isValidEmail } from './validation';

export interface SiteSettingsData {
  id: number;
  whatsappNumber: string;
  supportEmail: string;
  salesNotificationEmail: string;
  supportHours: string;
  deliveryEtaLagos: string;
  deliveryEtaOther: string;
  announcementEnabled: boolean;
  announcementText: string;
  announcementLink: string;
  announcementLinkLabel: string;
  announcementStartsAt: string | null;
  announcementEndsAt: string | null;
  auditRetentionDays: number;
  updatedAt: string;
}

export interface PublicSiteSettings {
  whatsappNumber: string;
  supportEmail: string;
  supportHours: string;
  deliveryEtaLagos: string;
  deliveryEtaOther: string;
  announcementEnabled: boolean;
  announcementText: string;
  announcementLink: string;
  announcementLinkLabel: string;
  announcementStartsAt: string | null;
  announcementEndsAt: string | null;
}

export const ALLOWED_RETENTION_DAYS = [0, 30, 90, 180, 365, 730] as const;

export const DEFAULT_SITE_SETTINGS: SiteSettingsData = {
  id: 1,
  whatsappNumber: '2348155931140',
  supportEmail: 'support@holisbotanicals.com',
  salesNotificationEmail: 'sales@holisbotanicals.com',
  supportHours: 'Mon-Sat, 9AM-6PM WAT',
  deliveryEtaLagos: 'Same-day / 24 hours',
  deliveryEtaOther: '2–4 business days',
  announcementEnabled: false,
  announcementText: '',
  announcementLink: '',
  announcementLinkLabel: 'Learn more',
  announcementStartsAt: null,
  announcementEndsAt: null,
  auditRetentionDays: 365,
  updatedAt: new Date(0).toISOString(),
};

const CACHE_TTL_MS = 30_000;
let cachedSettings: { data: SiteSettingsData; expiresAt: number } | null = null;

function serializeRow(row: typeof siteSettings.$inferSelect): SiteSettingsData {
  return {
    id: row.id,
    whatsappNumber: row.whatsappNumber,
    supportEmail: row.supportEmail,
    salesNotificationEmail: row.salesNotificationEmail,
    supportHours: row.supportHours,
    deliveryEtaLagos: row.deliveryEtaLagos,
    deliveryEtaOther: row.deliveryEtaOther,
    announcementEnabled: row.announcementEnabled,
    announcementText: row.announcementText,
    announcementLink: row.announcementLink,
    announcementLinkLabel: row.announcementLinkLabel,
    announcementStartsAt: row.announcementStartsAt ? row.announcementStartsAt.toISOString() : null,
    announcementEndsAt: row.announcementEndsAt ? row.announcementEndsAt.toISOString() : null,
    auditRetentionDays: row.auditRetentionDays,
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : new Date().toISOString(),
  };
}

export function pickPublicSiteSettings(settings: SiteSettingsData): PublicSiteSettings {
  return {
    whatsappNumber: settings.whatsappNumber,
    supportEmail: settings.supportEmail,
    supportHours: settings.supportHours,
    deliveryEtaLagos: settings.deliveryEtaLagos,
    deliveryEtaOther: settings.deliveryEtaOther,
    announcementEnabled: settings.announcementEnabled,
    announcementText: settings.announcementText,
    announcementLink: settings.announcementLink,
    announcementLinkLabel: settings.announcementLinkLabel,
    announcementStartsAt: settings.announcementStartsAt,
    announcementEndsAt: settings.announcementEndsAt,
  };
}

export function invalidateSiteSettingsCache(): void {
  cachedSettings = null;
}

export async function getSiteSettings(options?: { bypassCache?: boolean }): Promise<SiteSettingsData> {
  if (!options?.bypassCache && cachedSettings && Date.now() < cachedSettings.expiresAt) {
    return cachedSettings.data;
  }

  try {
    const [row] = await db.select().from(siteSettings).where(eq(siteSettings.id, 1)).limit(1);
    const data = row ? serializeRow(row) : { ...DEFAULT_SITE_SETTINGS };
    cachedSettings = { data, expiresAt: Date.now() + CACHE_TTL_MS };
    return data;
  } catch {
    return { ...DEFAULT_SITE_SETTINGS };
  }
}

export interface ValidatedSiteSettingsInput {
  whatsappNumber: string;
  supportEmail: string;
  salesNotificationEmail: string;
  supportHours: string;
  deliveryEtaLagos: string;
  deliveryEtaOther: string;
  announcementEnabled: boolean;
  announcementText: string;
  announcementLink: string;
  announcementLinkLabel: string;
  announcementStartsAt: Date | null;
  announcementEndsAt: Date | null;
  auditRetentionDays: number;
}

export function validateSiteSettingsInput(
  body: unknown,
): { ok: true; value: ValidatedSiteSettingsInput } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid JSON body' };
  }
  const b = body as Record<string, unknown>;

  const rawWa = typeof b.whatsappNumber === 'string' ? b.whatsappNumber.replace(/\D/g, '') : '';
  if (rawWa.length < 10 || rawWa.length > 15) {
    return { ok: false, error: 'WhatsApp number must contain 10 to 15 digits (e.g. 2348155931140).' };
  }

  const supportEmail = typeof b.supportEmail === 'string' ? b.supportEmail.trim().toLowerCase() : '';
  if (!isValidEmail(supportEmail)) {
    return { ok: false, error: 'Please provide a valid support email address.' };
  }

  const salesNotificationEmail =
    typeof b.salesNotificationEmail === 'string' ? b.salesNotificationEmail.trim().toLowerCase() : '';
  if (!isValidEmail(salesNotificationEmail)) {
    return { ok: false, error: 'Please provide a valid sales notification email address.' };
  }

  const supportHours = typeof b.supportHours === 'string' ? b.supportHours.trim() : '';
  if (!supportHours || supportHours.length > 120) {
    return { ok: false, error: 'Support hours must be between 1 and 120 characters.' };
  }

  const deliveryEtaLagos = typeof b.deliveryEtaLagos === 'string' ? b.deliveryEtaLagos.trim() : '';
  if (!deliveryEtaLagos || deliveryEtaLagos.length > 120) {
    return { ok: false, error: 'Lagos delivery ETA must be between 1 and 120 characters.' };
  }

  const deliveryEtaOther = typeof b.deliveryEtaOther === 'string' ? b.deliveryEtaOther.trim() : '';
  if (!deliveryEtaOther || deliveryEtaOther.length > 120) {
    return { ok: false, error: 'Outside-Lagos delivery ETA must be between 1 and 120 characters.' };
  }

  const announcementEnabled = Boolean(b.announcementEnabled);
  const announcementText = typeof b.announcementText === 'string' ? b.announcementText.trim() : '';
  if (announcementText.length > 280) {
    return { ok: false, error: 'Announcement text must be 280 characters or fewer.' };
  }

  const announcementLink = typeof b.announcementLink === 'string' ? b.announcementLink.trim() : '';
  if (announcementLink.length > 300) {
    return { ok: false, error: 'Announcement link must be 300 characters or fewer.' };
  }
  if (announcementLink) {
    const isSafeRelative = announcementLink.startsWith('/') && !announcementLink.startsWith('//');
    const isSafeHttps = announcementLink.startsWith('https://');
    if (!isSafeRelative && !isSafeHttps) {
      return {
        ok: false,
        error: 'Announcement link must start with "/" (internal path) or "https://".',
      };
    }
  }

  const rawLabel =
    typeof b.announcementLinkLabel === 'string' ? b.announcementLinkLabel.trim() : '';
  const announcementLinkLabel = rawLabel || 'Learn more';
  if (announcementLinkLabel.length > 60) {
    return { ok: false, error: 'Announcement link label must be 60 characters or fewer.' };
  }

  const parseDate = (val: unknown, label: string): { date: Date | null } | { error: string } => {
    if (val === null || val === undefined || val === '') return { date: null };
    if (typeof val !== 'string') return { error: `Invalid ${label}.` };
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return { error: `Invalid ${label}.` };
    return { date: d };
  };

  const startRes = parseDate(b.announcementStartsAt, 'announcement start date');
  if ('error' in startRes) return { ok: false, error: startRes.error };
  const endRes = parseDate(b.announcementEndsAt, 'announcement end date');
  if ('error' in endRes) return { ok: false, error: endRes.error };

  if (startRes.date && endRes.date && endRes.date.getTime() < startRes.date.getTime()) {
    return { ok: false, error: 'Announcement end date cannot be earlier than start date.' };
  }

  const rawRetention = b.auditRetentionDays;
  const auditRetentionDays =
    typeof rawRetention === 'number' && Number.isInteger(rawRetention)
      ? rawRetention
      : Number(rawRetention);
  if (
    !Number.isInteger(auditRetentionDays) ||
    !(ALLOWED_RETENTION_DAYS as readonly number[]).includes(auditRetentionDays)
  ) {
    return { ok: false, error: 'Invalid audit log retention policy.' };
  }

  return {
    ok: true,
    value: {
      whatsappNumber: rawWa,
      supportEmail,
      salesNotificationEmail,
      supportHours,
      deliveryEtaLagos,
      deliveryEtaOther,
      announcementEnabled,
      announcementText,
      announcementLink,
      announcementLinkLabel,
      announcementStartsAt: startRes.date,
      announcementEndsAt: endRes.date,
      auditRetentionDays,
    },
  };
}
