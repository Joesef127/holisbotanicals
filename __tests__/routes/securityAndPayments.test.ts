// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createHmac } from 'node:crypto';

vi.hoisted(() => {
  process.env.JWT_SECRET = 'test-jwt-secret-12345';
  process.env.PAYAZA_SECRET_KEY = 'test-payaza-secret';
  process.env.KORAPAY_SECRET_KEY = 'test-korapay-secret';
});

const mockSelect = vi.fn();
const mockInsert = vi.fn();
const mockUpdate = vi.fn();
const mockDelete = vi.fn();
const mockSendOrderConfirmationEmail = vi.fn().mockResolvedValue(true);
const mockSendVerificationEmail = vi.fn().mockResolvedValue(true);
const mockSendVerificationSMS = vi.fn().mockResolvedValue(true);
const mockSyncToSheet = vi.fn().mockResolvedValue(true);
const mockLogAudit = vi.fn().mockResolvedValue(undefined);

vi.mock('../../server/utils/audit', () => ({
  logAudit: (...args: unknown[]) => mockLogAudit(...args),
  diffObjects: () => null,
}));

vi.mock('../../server/db', () => ({
  db: {
    select: () => mockSelect(),
    insert: (table: unknown) => mockInsert(table),
    update: (table: unknown) => mockUpdate(table),
    delete: (table: unknown) => mockDelete(table),
  },
}));

vi.mock('../../server/middleware/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../server/middleware/auth')>();
  return {
    ...actual,
    requireAdmin: async (_c: unknown, next: () => Promise<void>) => next(),
  };
});

vi.mock('../../server/utils/email', () => ({
  sendOrderConfirmationEmail: (...args: unknown[]) => mockSendOrderConfirmationEmail(...args),
  sendVerificationEmail: (...args: unknown[]) => mockSendVerificationEmail(...args),
}));

vi.mock('../../server/utils/sms', () => ({
  sendVerificationSMS: (...args: unknown[]) => mockSendVerificationSMS(...args),
}));

vi.mock('../../server/utils/sheets', () => ({
  syncToSheet: (...args: unknown[]) => mockSyncToSheet(...args),
}));

import data from '../../server/routes/data';
import payments from '../../server/routes/payments';
import auth from '../../server/routes/auth';
import blog, { sanitizeBlogContent } from '../../server/routes/blog';
import { orders, prostanonePackages, menosetPackages } from '../../server/db/schema';

let ipCounter = 1;
const nextIp = () => `10.0.0.${ipCounter++}`;

describe('Security, Payments & Hardening Integration Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSendOrderConfirmationEmail.mockResolvedValue(true);
    mockSyncToSheet.mockResolvedValue(true);
  });

  describe('1. Server-side authoritative order pricing (POST /api/orders)', () => {
    it('ignores tampered totalAmount and paymentStatus, computes DB total + delivery fee, and forces pending', async () => {
      // priceOrder queries prostanonePackages then menosetPackages
      mockSelect
        .mockReturnValueOnce({
          from: () => ({
            where: () =>
              Promise.resolve([
                { id: 'most-valuable', name: 'Most Valuable Package', price: 39000, containers: 3 },
              ]),
          }),
        })
        .mockReturnValueOnce({
          from: () => ({
            where: () => Promise.resolve([]),
          }),
        });

      let insertedValues: Record<string, unknown> | undefined;
      mockInsert.mockImplementationOnce(() => ({
        values: (vals: Record<string, unknown>) => {
          insertedValues = vals;
          return {
            returning: () => Promise.resolve([{ id: 1, ...vals }]),
          };
        },
      }));

      const res = await data.request('/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': nextIp() },
        body: JSON.stringify({
          items: [{ packageId: 'most-valuable', quantity: 2 }],
          name: 'Chidi Okonkwo',
          email: 'chidi@example.com',
          phone: '08012345678',
          address: '12 Adeola Odeku Street',
          city: 'Victoria Island',
          state: 'Lagos',
          paymentMethod: 'korapay',
          // Tampered client fields that must be ignored
          totalAmount: 1,
          deliveryFee: 0,
          paymentStatus: 'paid',
          orderId: 'FAKE-0001',
        }),
      });

      expect(res.status).toBe(201);
      const json = await res.json();
      expect(json.subtotal).toBe(78000);
      expect(json.deliveryFee).toBe(0);
      expect(json.totalAmount).toBe(78000);
      expect(json.orderId).not.toBe('FAKE-0001');
      expect(insertedValues?.totalAmount).toBe(78000);
      expect(insertedValues?.paymentStatus).toBe('pending');
    });

    it('forces cod_pending and adds state delivery fee for non-Lagos COD orders', async () => {
      mockSelect
        .mockReturnValueOnce({ from: () => ({ where: () => Promise.resolve([]) }) })
        .mockReturnValueOnce({
          from: () => ({
            where: () =>
              Promise.resolve([
                { id: 'menoset-starter', name: 'Menoset Starter', price: 15000, containers: 1 },
              ]),
          }),
        });

      let insertedValues: Record<string, unknown> | undefined;
      mockInsert.mockImplementationOnce(() => ({
        values: (vals: Record<string, unknown>) => {
          insertedValues = vals;
          return {
            returning: () => Promise.resolve([{ id: 2, ...vals }]),
          };
        },
      }));
      mockUpdate.mockReturnValueOnce({
        set: () => ({ where: () => Promise.resolve() }),
      });

      const res = await data.request('/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': nextIp() },
        body: JSON.stringify({
          items: [{ packageId: 'menoset-starter', quantity: 1 }],
          name: 'Amina Bello',
          email: 'amina@example.com',
          phone: '08012345678',
          address: '14 Ring Road',
          city: 'Ibadan',
          state: 'Oyo',
          paymentMethod: 'cod',
          totalAmount: 100,
          paymentStatus: 'paid',
        }),
      });

      expect(res.status).toBe(201);
      const json = await res.json();
      // 1 pack (0.35 kg <= 1 kg) in South West Oyo -> 5000 delivery fee
      expect(json.subtotal).toBe(15000);
      expect(json.deliveryFee).toBe(5000);
      expect(json.totalAmount).toBe(20000);
      expect(insertedValues?.paymentStatus).toBe('cod_pending');
      expect(mockSendOrderConfirmationEmail).toHaveBeenCalledTimes(1);
    });

    it('allows empty email on source="cta" orders, rejects empty email otherwise, and rejects invalid non-empty email', async () => {
      // 1) Empty email without source="cta" -> 400
      const missingRes = await data.request('/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': nextIp() },
        body: JSON.stringify({
          items: [{ packageId: 'starter', quantity: 1 }],
          name: 'Chidi Okonkwo',
          email: '',
          phone: '08012345678',
          address: '12 Adeola Odeku Street',
          city: 'Lagos',
          state: 'Lagos',
          paymentMethod: 'cod',
        }),
      });
      expect(missingRes.status).toBe(400);

      // 2) Malformed non-empty email even with source="cta" -> 400
      const badEmailRes = await data.request('/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': nextIp() },
        body: JSON.stringify({
          source: 'cta',
          items: [{ packageId: 'starter', quantity: 1 }],
          name: 'Chidi Okonkwo',
          email: 'not-an-email',
          phone: '08012345678',
          address: '12 Adeola Odeku Street',
          city: '',
          state: 'Lagos',
          paymentMethod: 'cod',
        }),
      });
      expect(badEmailRes.status).toBe(400);

      // 3) Empty email with source="cta" -> 201
      mockSelect
        .mockReturnValueOnce({
          from: () => ({
            where: () =>
              Promise.resolve([
                { id: 'starter', name: 'Starter Pack', price: 15000, containers: 1 },
              ]),
          }),
        })
        .mockReturnValueOnce({ from: () => ({ where: () => Promise.resolve([]) }) });

      mockInsert.mockImplementationOnce(() => ({
        values: (vals: Record<string, unknown>) => ({
          returning: () => Promise.resolve([{ id: 3, ...vals }]),
        }),
      }));
      mockUpdate.mockReturnValueOnce({
        set: () => ({ where: () => Promise.resolve() }),
      });

      const ctaRes = await data.request('/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': nextIp() },
        body: JSON.stringify({
          source: 'cta',
          items: [{ packageId: 'starter', quantity: 1 }],
          name: 'Chidi Okonkwo',
          email: '',
          phone: '08012345678',
          address: '12 Adeola Odeku Street',
          city: '',
          state: 'Lagos',
          paymentMethod: 'cod',
        }),
      });
      expect(ctaRes.status).toBe(201);
      const ctaJson = await ctaRes.json();
      expect(ctaJson.orderId).toMatch(/^CTA-/);
      expect(ctaJson.totalAmount).toBe(15000);
    });

    it('rejects order with 409 PRICE_CHANGED when expectedTotal does not match live DB total', async () => {
      mockSelect
        .mockReturnValueOnce({
          from: () => ({
            where: () =>
              Promise.resolve([
                { id: 'starter', name: 'Starter Pack', price: 20000, containers: 1 },
              ]),
          }),
        })
        .mockReturnValueOnce({ from: () => ({ where: () => Promise.resolve([]) }) });

      const res = await data.request('/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': nextIp() },
        body: JSON.stringify({
          items: [{ packageId: 'starter', quantity: 1 }],
          expectedTotal: 15000,
          name: 'Chidi Okonkwo',
          email: 'chidi@example.com',
          phone: '08012345678',
          address: '12 Adeola Odeku Street',
          city: 'Victoria Island',
          state: 'Lagos',
          paymentMethod: 'cod',
        }),
      });

      expect(res.status).toBe(409);
      const json = await res.json();
      expect(json.code).toBe('PRICE_CHANGED');
      expect(json.totalAmount).toBe(20000);
      expect(json.expectedTotal).toBe(15000);
      expect(mockInsert).not.toHaveBeenCalled();
      expect(mockSendOrderConfirmationEmail).not.toHaveBeenCalled();
    });

    it('accepts order with 201 when expectedTotal matches DB total, and rejects invalid expectedTotal with 400', async () => {
      const badRes = await data.request('/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': nextIp() },
        body: JSON.stringify({
          items: [{ packageId: 'starter', quantity: 1 }],
          expectedTotal: -100,
          name: 'Chidi Okonkwo',
          email: 'chidi@example.com',
          phone: '08012345678',
          address: '12 Adeola Odeku Street',
          city: 'Victoria Island',
          state: 'Lagos',
          paymentMethod: 'cod',
        }),
      });
      expect(badRes.status).toBe(400);

      mockSelect
        .mockReturnValueOnce({
          from: () => ({
            where: () =>
              Promise.resolve([
                { id: 'starter', name: 'Starter Pack', price: 20000, containers: 1 },
              ]),
          }),
        })
        .mockReturnValueOnce({ from: () => ({ where: () => Promise.resolve([]) }) });

      mockInsert.mockImplementationOnce(() => ({
        values: (vals: Record<string, unknown>) => ({
          returning: () => Promise.resolve([{ id: 4, ...vals }]),
        }),
      }));
      mockUpdate.mockReturnValueOnce({
        set: () => ({ where: () => Promise.resolve() }),
      });

      const okRes = await data.request('/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': nextIp() },
        body: JSON.stringify({
          items: [{ packageId: 'starter', quantity: 1 }],
          expectedTotal: 20000,
          name: 'Chidi Okonkwo',
          email: 'chidi@example.com',
          phone: '08012345678',
          address: '12 Adeola Odeku Street',
          city: 'Victoria Island',
          state: 'Lagos',
          paymentMethod: 'cod',
        }),
      });
      expect(okRes.status).toBe(201);
      expect((await okRes.json()).totalAmount).toBe(20000);
    });
  });

  describe('2. Payaza & KoraPay amount verification & webhooks', () => {
    const baseOrder = {
      id: 42,
      orderId: '0912-ABCD',
      name: 'Emeka Obi',
      email: 'emeka@example.com',
      phone: '08012345678',
      altPhone: null,
      shippingAddress: '10 Ikoyi Road, Lagos',
      notes: null,
      itemsOrdered: '1x Starter Pack (₦15,000)',
      deliveryFee: 0,
      totalAmount: 15000,
      paymentMethod: 'Online (Payaza)',
      paymentReference: 'PR-TEST-1',
      paymentStatus: 'pending',
      checkoutStep: 'payaza_payment_initiated',
      reminderSent: false,
      confirmationEmailSent: false,
      deletedAt: null,
      createdAt: new Date(),
    };

    it('rejects underpaid Payaza transaction and marks order underpaid', async () => {
      mockSelect.mockReturnValueOnce({
        from: () => ({
          where: () => ({ limit: () => Promise.resolve([baseOrder]) }),
        }),
      });
      global.fetch = vi.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: { transaction_status: 'Completed', amount_received: 500, currency: 'NGN' },
        }),
      });

      let updateSet: Record<string, unknown> | undefined;
      mockUpdate.mockImplementationOnce(() => ({
        set: (vals: Record<string, unknown>) => {
          updateSet = vals;
          return { where: () => Promise.resolve() };
        },
      }));

      const res = await payments.request('/verify-payaza', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': nextIp() },
        body: JSON.stringify({ reference: 'PR-TEST-1' }),
      });

      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.status).toBe('failed');
      expect(updateSet?.paymentStatus).toBe('underpaid');
      expect(mockSendOrderConfirmationEmail).not.toHaveBeenCalled();
    });

    it('marks KoraPay order paid and sends confirmation email once when amount matches', async () => {
      mockSelect.mockReturnValueOnce({
        from: () => ({
          where: () => ({ limit: () => Promise.resolve([{ ...baseOrder, paymentMethod: 'Online (KoraPay)' }]) }),
        }),
      });
      global.fetch = vi.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: { status: 'success', amount: 15000, currency: 'NGN' },
        }),
      });

      mockUpdate
        .mockReturnValueOnce({
          set: () => ({
            where: () => ({ returning: () => Promise.resolve([{ ...baseOrder, paymentStatus: 'paid' }]) }),
          }),
        })
        .mockReturnValueOnce({
          set: () => ({
            where: () => ({ returning: () => Promise.resolve([{ ...baseOrder, confirmationEmailSent: true }]) }),
          }),
        });

      const res = await payments.request('/verify-korapay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': nextIp() },
        body: JSON.stringify({ reference: 'PR-TEST-1' }),
      });

      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.status).toBe('success');
      expect(json.totalAmount).toBe(15000);
      expect(mockSendOrderConfirmationEmail).toHaveBeenCalledTimes(1);
    });

    it('rejects KoraPay webhook with invalid HMAC-SHA256 signature (401)', async () => {
      const payload = { event: 'charge.success', data: { reference: 'PR-TEST-1' } };
      const res = await payments.request('/webhooks/korapay', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-korapay-signature': 'deadbeef',
        },
        body: JSON.stringify(payload),
      });

      expect(res.status).toBe(401);
      expect(mockSelect).not.toHaveBeenCalled();
    });

    it('accepts KoraPay webhook with valid HMAC-SHA256 signature', async () => {
      const payload = { event: 'charge.success', data: { reference: 'PR-ALREADY-PAID' } };
      const sig = createHmac('sha256', process.env.KORAPAY_SECRET_KEY!)
        .update(JSON.stringify(payload.data))
        .digest('hex');

      mockSelect.mockReturnValueOnce({
        from: () => ({
          where: () => ({ limit: () => Promise.resolve([{ ...baseOrder, paymentStatus: 'paid' }]) }),
        }),
      });

      const res = await payments.request('/webhooks/korapay', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-korapay-signature': sig,
        },
        body: JSON.stringify(payload),
      });

      expect(res.status).toBe(200);
    });
  });

  describe('3. DELETE safeguards (orders, distributors, subscribers, contacts)', () => {
    for (const path of ['/orders', '/distributors', '/subscribers', '/contacts']) {
      it(`DELETE ${path} with {} returns 400 and touches zero rows`, async () => {
        const res = await data.request(path, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        });
        expect(res.status).toBe(400);
        expect(mockDelete).not.toHaveBeenCalled();
        expect(mockUpdate).not.toHaveBeenCalled();
      });

      it(`DELETE ${path} with empty ids: [] returns 400`, async () => {
        const res = await data.request(path, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: [] }),
        });
        expect(res.status).toBe(400);
        expect(mockDelete).not.toHaveBeenCalled();
        expect(mockUpdate).not.toHaveBeenCalled();
      });
    }

    it('DELETE /orders with { ids: [1] } soft-deletes via deletedAt instead of hard-delete', async () => {
      let updatedSet: Record<string, unknown> | undefined;
      mockUpdate.mockImplementationOnce((tbl) => {
        expect(tbl).toBe(orders);
        return {
          set: (vals: Record<string, unknown>) => {
            updatedSet = vals;
            return { where: () => Promise.resolve() };
          },
        };
      });

      const res = await data.request('/orders', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: [1] }),
      });

      expect(res.status).toBe(200);
      expect(updatedSet?.deletedAt).toBeInstanceOf(Date);
      expect(mockDelete).not.toHaveBeenCalled();
    });

    it('DELETE /contacts with { clearAll: true } deletes explicitly', async () => {
      mockDelete.mockReturnValueOnce(Promise.resolve());
      const res = await data.request('/contacts', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clearAll: true }),
      });
      expect(res.status).toBe(200);
      expect(mockDelete).toHaveBeenCalledTimes(1);
    });
  });

  describe('4. Admin OTP attempt lockouts & resend cooldown', () => {
    it('locks out and invalidates challenge on 5th failed OTP attempt (429)', async () => {
      const storedHash = createHmac('sha256', process.env.JWT_SECRET!).update('123456').digest('hex');
      mockSelect.mockReturnValueOnce({
        from: () => ({
          where: () =>
            Promise.resolve([
              {
                id: 1,
                email: 'admin@holisbotanicals.com',
                twoFactorEnabled: true,
                twoFactorMethod: 'email',
                loginChallenge: 'valid-challenge',
                loginChallengeExpiresAt: new Date(Date.now() + 60_000),
                verificationToken: storedHash,
                verificationTokenExpiresAt: new Date(Date.now() + 60_000),
                failedOtpAttempts: 4,
              },
            ]),
        }),
      });

      let updatedSet: Record<string, unknown> | undefined;
      mockUpdate.mockImplementationOnce(() => ({
        set: (vals: Record<string, unknown>) => {
          updatedSet = vals;
          return { where: () => Promise.resolve() };
        },
      }));

      const res = await auth.request('/verify-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': nextIp() },
        body: JSON.stringify({
          email: 'admin@holisbotanicals.com',
          verificationToken: '000000',
          loginChallenge: 'valid-challenge',
        }),
      });

      expect(res.status).toBe(429);
      expect(updatedSet?.failedOtpAttempts).toBe(5);
      expect(updatedSet?.verificationToken).toBeNull();
      expect(updatedSet?.loginChallenge).toBeNull();
    });

    it('enforces 60s server-side resend cooldown with Retry-After header (429)', async () => {
      mockSelect.mockReturnValueOnce({
        from: () => ({
          where: () =>
            Promise.resolve([
              {
                id: 1,
                email: 'admin@holisbotanicals.com',
                twoFactorEnabled: true,
                twoFactorMethod: 'email',
                loginChallenge: 'valid-challenge',
                loginChallengeExpiresAt: new Date(Date.now() + 60_000),
                lastOtpSentAt: new Date(Date.now() - 10_000),
              },
            ]),
        }),
      });

      const res = await auth.request('/resend-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': nextIp() },
        body: JSON.stringify({
          email: 'admin@holisbotanicals.com',
          loginChallenge: 'valid-challenge',
        }),
      });

      expect(res.status).toBe(429);
      const retryAfter = Number(res.headers.get('Retry-After'));
      expect(retryAfter).toBeGreaterThan(0);
      expect(retryAfter).toBeLessThanOrEqual(60);
    });
  });

  describe('5. HTML sanitization & mass-assignment protection', () => {
    it('strips scripts, event handlers, javascript: links and http: images while keeping safe TipTap formatting', () => {
      const dirty =
        '<h2>Heading</h2>' +
        '<p style="text-align:center">Hello <strong>world</strong></p>' +
        '<script>alert(1)</script>' +
        '<img src="http://evil.example/x.png" onerror="alert(2)">' +
        '<img src="https://cdn.example.com/ok.webp" alt="ok">' +
        '<a href="javascript:alert(3)">bad</a>' +
        '<a href="https://holisbotanicals.com">good</a>';

      const clean = sanitizeBlogContent(dirty);
      expect(clean).toContain('<h2>Heading</h2>');
      expect(clean).toContain('<strong>world</strong>');
      expect(clean).toContain('https://cdn.example.com/ok.webp');
      expect(clean).toContain('https://holisbotanicals.com');
      expect(clean).not.toContain('<script>');
      expect(clean).not.toContain('onerror');
      expect(clean).not.toContain('javascript:');
      expect(clean).not.toContain('http://evil.example');
    });

    it('PUT /api/blog/:slug ignores unallowlisted fields like views and id', async () => {
      let updatedSet: Record<string, unknown> | undefined;
      mockUpdate.mockImplementationOnce(() => ({
        set: (vals: Record<string, unknown>) => {
          updatedSet = vals;
          return {
            where: () => ({ returning: () => Promise.resolve([{ slug: 'post-1', ...vals }]) }),
          };
        },
      }));

      const res = await blog.request('/post-1', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 999,
          views: 99999,
          slug: 'hijacked-slug',
          title: 'Safe Title',
          contentType: 'html',
          content: '<p>Hi</p><script>xss()</script>',
        }),
      });

      expect(res.status).toBe(200);
      expect(updatedSet?.id).toBeUndefined();
      expect(updatedSet?.views).toBeUndefined();
      expect(updatedSet?.slug).toBeUndefined();
      expect(updatedSet?.title).toBe('Safe Title');
      expect(updatedSet?.content).toBe('<p>Hi</p>');
    });
  });
});

// Keep schema import referenced so TypeScript doesn't flag unused locals if expanded
void prostanonePackages;
void menosetPackages;
