// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import bcrypt from 'bcryptjs';

vi.hoisted(() => {
  process.env.JWT_SECRET = 'test-jwt-secret-analytics-settings';
  process.env.RESEND_API_KEY = 're_super_secret_key_should_never_leak';
  process.env.RESEND_FROM_EMAIL = 'no-reply@holisbotanicals.com';
  process.env.KORAPAY_SECRET_KEY = 'sk_korapay_secret_should_never_leak';
  process.env.PAYAZA_SECRET_KEY = 'sk_payaza_secret_should_never_leak';
  process.env.BLOB_READ_WRITE_TOKEN = 'vercel_blob_secret_should_never_leak';
});

const mockSelect = vi.fn();
const mockInsert = vi.fn();
const mockUpdate = vi.fn();
const mockExecute = vi.fn();
const mockLogAudit = vi.fn().mockResolvedValue(undefined);

vi.mock('../../server/utils/audit', () => ({
  logAudit: (...args: unknown[]) => mockLogAudit(...args),
  diffObjects: (prev: Record<string, unknown>, next: Record<string, unknown>, fields: string[]) => {
    const out: Record<string, { from: unknown; to: unknown }> = {};
    for (const f of fields) {
      if (prev[f] !== next[f]) out[f] = { from: prev[f], to: next[f] };
    }
    return Object.keys(out).length > 0 ? out : null;
  },
}));

vi.mock('../../server/db', () => ({
  db: {
    select: () => mockSelect(),
    insert: (table: unknown) => mockInsert(table),
    update: (table: unknown) => mockUpdate(table),
    execute: (query: unknown) => mockExecute(query),
  },
}));

vi.mock('../../server/middleware/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../server/middleware/auth')>();
  return {
    ...actual,
    requireAdmin: async (c: { set: (k: string, v: unknown) => void }, next: () => Promise<void>) => {
      c.set('admin', { adminId: 1, email: 'admin@holisbotanicals.com', sid: 'cur-sid', tv: 0 });
      await next();
    },
    createAdminSession: vi.fn().mockResolvedValue('cur-sid'),
  };
});

import { computeOrderAnalytics } from '../../server/utils/analytics';
import settingsRoute from '../../server/routes/settings';
import authRoute from '../../server/routes/auth';
import { invalidateSiteSettingsCache } from '../../server/utils/siteSettings';

let ipCounter = 1;
const nextIp = () => `10.1.0.${ipCounter++}`;

describe('Analytics, Site Settings & Password Change', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    invalidateSiteSettingsCache();
  });

  describe('1. computeOrderAnalytics', () => {
    const now = new Date('2026-12-23T12:00:00.000Z');

    it('returns zeroed summary and continuous buckets for empty orders', () => {
      const res = computeOrderAnalytics([], '7d', { now });
      expect(res.series).toHaveLength(7);
      expect(res.summary.revenue).toBe(0);
      expect(res.summary.totalOrders).toBe(0);
      expect(res.summary.onlineConversionRate).toBeNull();
      expect(res.topStates).toEqual([]);
      expect(res.deltas).toEqual({
        revenuePct: null,
        ordersPct: null,
        confirmedPct: null,
        aovPct: null,
      });
    });

    it('computes deltas, product mix, payment mix, conversion rate, and top states for 30d', () => {
      const rows = [
        // Current 30d: online paid Prostanone in Lagos
        {
          id: 1,
          totalAmount: 40000,
          paymentStatus: 'paid',
          paymentMethod: 'Online (KoraPay)',
          itemsOrdered: '1x Prostanone Starter (₦40,000)',
          shippingAddress: '12 Adeola Odeku, VI, Lagos',
          createdAt: new Date('2026-12-20T10:00:00.000Z'),
        },
        // Current 30d: COD Menoset in Abuja
        {
          id: 2,
          totalAmount: 60000,
          paymentStatus: 'cod_pending',
          paymentMethod: 'Cash on Delivery (COD)',
          itemsOrdered: '1x Menoset Wellness Trio (₦60,000)',
          shippingAddress: '45 Aminu Kano Crescent, Wuse 2, FCT (Abuja)',
          createdAt: new Date('2026-12-18T10:00:00.000Z'),
        },
        // Current 30d: abandoned online order (not confirmed, lowers conversion rate)
        {
          id: 3,
          totalAmount: 25000,
          paymentStatus: 'pending',
          paymentMethod: 'Online (Payaza)',
          itemsOrdered: '1x Prostanone Starter (₦25,000)',
          shippingAddress: '5 Ring Road, Ibadan, Oyo',
          createdAt: new Date('2026-12-17T10:00:00.000Z'),
        },
        // Current 30d: mixed Prostanone + Menoset order in Lagos
        {
          id: 4,
          totalAmount: 100000,
          paymentStatus: 'success',
          paymentMethod: 'Online (Payaza)',
          itemsOrdered: '1x Prostanone Pack, 1x Menoset Pack',
          shippingAddress: '10 Admiralty Way, Lekki, Lagos',
          createdAt: new Date('2026-12-15T10:00:00.000Z'),
        },
        // Previous 30d: confirmed online order of 100,000
        {
          id: 5,
          totalAmount: 100000,
          paymentStatus: 'paid',
          paymentMethod: 'Online (KoraPay)',
          itemsOrdered: '1x Prostanone Trio',
          shippingAddress: '1 Test St, Lagos',
          createdAt: new Date('2026-11-10T10:00:00.000Z'),
        },
      ];

      const res = computeOrderAnalytics(rows, '30d', { now });
      expect(res.series).toHaveLength(30);
      expect(res.summary.totalOrders).toBe(4);
      expect(res.summary.confirmedOrders).toBe(3);
      expect(res.summary.revenue).toBe(200000);
      expect(res.summary.onlinePaidOrders).toBe(2);
      expect(res.summary.codOrders).toBe(1);
      expect(res.summary.onlineAttempted).toBe(3);
      expect(res.summary.onlineCompleted).toBe(2);
      expect(res.summary.onlineConversionRate).toBe(67);
      // Revenue went from 100,000 -> 200,000 (+100%)
      expect(res.deltas?.revenuePct).toBe(100);

      // Product mix splits mixed order 50/50
      expect(res.productMix.prostanone.revenue).toBe(90000);
      expect(res.productMix.menoset.revenue).toBe(110000);

      // Top states: Lagos (2), FCT (Abuja) (1)
      expect(res.topStates[0]).toEqual({ state: 'Lagos', orders: 2, revenue: 140000 });
      expect(res.topStates[1]).toEqual({ state: 'FCT (Abuja)', orders: 1, revenue: 60000 });
    });

    it('returns null deltas for range="all"', () => {
      const res = computeOrderAnalytics(
        [
          {
            id: 1,
            totalAmount: 20000,
            paymentStatus: 'paid',
            paymentMethod: 'Online (KoraPay)',
            itemsOrdered: '1x Prostanone',
            shippingAddress: 'Ikoyi, Lagos',
            createdAt: new Date('2026-08-01T00:00:00.000Z'),
          },
        ],
        'all',
        { now },
      );
      expect(res.deltas).toBeNull();
      expect(res.summary.revenue).toBe(20000);
      expect(res.series.length).toBeGreaterThanOrEqual(5);
    });
  });

  describe('2. Site settings & integration health endpoints', () => {
    it('GET /api/settings/public returns only public fields (no salesNotificationEmail or auditRetentionDays)', async () => {
      mockSelect.mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: () =>
              Promise.resolve([
                {
                  id: 1,
                  whatsappNumber: '2348012345678',
                  supportEmail: 'help@holisbotanicals.com',
                  salesNotificationEmail: 'secret-sales@holisbotanicals.com',
                  supportHours: 'Mon-Fri 9-5',
                  deliveryEtaLagos: '24 hrs',
                  deliveryEtaOther: '3-5 days',
                  announcementEnabled: true,
                  announcementText: 'Free shipping!',
                  announcementLink: '/prostanone',
                  announcementLinkLabel: 'Shop now',
                  announcementStartsAt: null,
                  announcementEndsAt: null,
                  auditRetentionDays: 180,
                  updatedAt: new Date(),
                },
              ]),
          }),
        }),
      });

      const res = await settingsRoute.request('/public');
      expect(res.status).toBe(200);
      const json = (await res.json()) as Record<string, unknown>;
      expect(json.whatsappNumber).toBe('2348012345678');
      expect(json.announcementText).toBe('Free shipping!');
      expect(json.salesNotificationEmail).toBeUndefined();
      expect(json.auditRetentionDays).toBeUndefined();
    });

    it('PUT /api/settings rejects javascript: announcement links with 400', async () => {
      const res = await settingsRoute.request('/', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          whatsappNumber: '2348155931140',
          supportEmail: 'support@holisbotanicals.com',
          salesNotificationEmail: 'sales@holisbotanicals.com',
          supportHours: 'Mon-Sat, 9AM-6PM WAT',
          deliveryEtaLagos: 'Same-day',
          deliveryEtaOther: '2-4 days',
          announcementEnabled: true,
          announcementText: 'Bad link',
          announcementLink: 'javascript:alert(1)',
          announcementLinkLabel: 'Click',
          auditRetentionDays: 365,
        }),
      });

      expect(res.status).toBe(400);
      expect(mockInsert).not.toHaveBeenCalled();
    });

    it('PUT /api/settings persists valid settings and logs audit diff', async () => {
      // Previous row read
      mockSelect.mockReturnValueOnce({
        from: () => ({
          where: () => ({ limit: () => Promise.resolve([]) }),
        }),
      });

      const savedRow = {
        id: 1,
        whatsappNumber: '2348099999999',
        supportEmail: 'support@holisbotanicals.com',
        salesNotificationEmail: 'sales@holisbotanicals.com',
        supportHours: 'Mon-Sat, 9AM-6PM WAT',
        deliveryEtaLagos: 'Same-day',
        deliveryEtaOther: '2-4 days',
        announcementEnabled: true,
        announcementText: 'Holiday promo!',
        announcementLink: '/menoset',
        announcementLinkLabel: 'Explore',
        announcementStartsAt: null,
        announcementEndsAt: null,
        auditRetentionDays: 180,
        updatedAt: new Date(),
      };

      mockInsert.mockReturnValueOnce({
        values: () => ({
          onConflictDoUpdate: () => ({
            returning: () => Promise.resolve([savedRow]),
          }),
        }),
      });

      const res = await settingsRoute.request('/', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          whatsappNumber: '+234 809 999 9999',
          supportEmail: 'support@holisbotanicals.com',
          salesNotificationEmail: 'sales@holisbotanicals.com',
          supportHours: 'Mon-Sat, 9AM-6PM WAT',
          deliveryEtaLagos: 'Same-day',
          deliveryEtaOther: '2-4 days',
          announcementEnabled: true,
          announcementText: 'Holiday promo!',
          announcementLink: '/menoset',
          announcementLinkLabel: 'Explore',
          auditRetentionDays: 180,
        }),
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as { whatsappNumber: string; auditRetentionDays: number };
      expect(json.whatsappNumber).toBe('2348099999999');
      expect(json.auditRetentionDays).toBe(180);
      expect(mockLogAudit).toHaveBeenCalledTimes(1);
      expect(mockLogAudit.mock.calls[0][1].action).toBe('settings.updated');
    });

    it('GET /api/settings/integrations returns health statuses without leaking secret values', async () => {
      mockExecute.mockResolvedValueOnce([{ '?column?': 1 }]);
      const res = await settingsRoute.request('/integrations');
      expect(res.status).toBe(200);
      const rawText = await res.text();
      expect(rawText).not.toContain('re_super_secret_key_should_never_leak');
      expect(rawText).not.toContain('sk_korapay_secret_should_never_leak');
      expect(rawText).not.toContain('sk_payaza_secret_should_never_leak');
      expect(rawText).not.toContain('vercel_blob_secret_should_never_leak');

      const json = JSON.parse(rawText) as {
        integrations: Array<{ key: string; status: string }>;
      };
      expect(json.integrations.find((i) => i.key === 'database')?.status).toBe('connected');
      expect(json.integrations.find((i) => i.key === 'resend')?.status).toBe('configured');
    });
  });

  describe('3. POST /api/auth/change-password', () => {
    it('rejects weak passwords with 400', async () => {
      const res = await authRoute.request('/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': nextIp() },
        body: JSON.stringify({ currentPassword: 'OldPassword1', newPassword: 'weak' }),
      });
      expect(res.status).toBe(400);
    });

    it('rejects incorrect current password with 401', async () => {
      const hash = await bcrypt.hash('CorrectPass1', 4);
      mockSelect.mockReturnValueOnce({
        from: () => ({
          where: () =>
            Promise.resolve([
              { id: 1, email: 'admin@holisbotanicals.com', passwordHash: hash, tokenVersion: 0 },
            ]),
        }),
      });

      const res = await authRoute.request('/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': nextIp() },
        body: JSON.stringify({ currentPassword: 'WrongPassword1', newPassword: 'NewStrongPassword1' }),
      });
      expect(res.status).toBe(401);
      expect(mockUpdate).not.toHaveBeenCalled();
    });

    it('updates password hash, increments tokenVersion, and revokes other sessions when valid', async () => {
      const oldHash = await bcrypt.hash('OldStrongPass1', 4);
      mockSelect.mockReturnValueOnce({
        from: () => ({
          where: () =>
            Promise.resolve([
              { id: 1, email: 'admin@holisbotanicals.com', passwordHash: oldHash, tokenVersion: 2 },
            ]),
        }),
      });

      let adminUpdateSet: Record<string, unknown> | undefined;
      mockUpdate
        .mockImplementationOnce(() => ({
          set: (vals: Record<string, unknown>) => {
            adminUpdateSet = vals;
            return { where: () => Promise.resolve() };
          },
        }))
        .mockImplementationOnce(() => ({
          set: () => ({ where: () => Promise.resolve() }),
        }));

      const res = await authRoute.request('/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': nextIp() },
        body: JSON.stringify({
          currentPassword: 'OldStrongPass1',
          newPassword: 'BrandNewPassword9',
        }),
      });

      expect(res.status).toBe(200);
      expect(adminUpdateSet?.tokenVersion).toBe(3);
      expect(typeof adminUpdateSet?.passwordHash).toBe('string');
      expect(await bcrypt.compare('BrandNewPassword9', adminUpdateSet?.passwordHash as string)).toBe(true);
      expect(mockLogAudit).toHaveBeenCalled();
    });
  });
});
