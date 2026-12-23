// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.hoisted(() => {
  process.env.JWT_SECRET = 'test-audit-secret-12345';
});

const mockSelect = vi.fn();
const mockInsert = vi.fn();

vi.mock('../../server/db', () => ({
  db: {
    select: (fields?: unknown) => mockSelect(fields),
    insert: (table: unknown) => mockInsert(table),
  },
}));

vi.mock('../../server/middleware/auth', () => ({
  requireAdmin: async (_c: unknown, next: () => Promise<void>) => next(),
}));

import { sanitizeMetadata, diffObjects, logAudit } from '../../server/utils/audit';
import auditLogsRoute from '../../server/routes/auditLogs';

describe('Audit log helpers and API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('sanitizeMetadata redacts sensitive keys recursively and truncates long strings', () => {
    const clean = sanitizeMetadata({
      password: 'plain-password',
      nested: {
        verificationToken: '123456',
        otpCode: '654321',
        authorization: 'Bearer secret',
        safeField: 'hello',
      },
      longText: 'x'.repeat(600),
    });

    expect(clean?.password).toBe('[REDACTED]');
    const nested = clean?.nested as Record<string, unknown>;
    expect(nested.verificationToken).toBe('[REDACTED]');
    expect(nested.otpCode).toBe('[REDACTED]');
    expect(nested.authorization).toBe('[REDACTED]');
    expect(nested.safeField).toBe('hello');
    expect(String(clean?.longText).length).toBeLessThan(510);
  });

  it('diffObjects returns only changed fields and null when identical', () => {
    expect(
      diffObjects({ name: 'A', price: 15000 }, { name: 'A', price: 15000 }, ['name', 'price']),
    ).toBeNull();

    expect(
      diffObjects(
        { name: 'Starter', price: 15000, badge: null },
        { name: 'Starter', price: 18000, badge: 'NEW' },
        ['name', 'price', 'badge'],
      ),
    ).toEqual({
      price: { from: 15000, to: 18000 },
      badge: { from: null, to: 'NEW' },
    });
  });

  it('logAudit swallows DB errors so primary requests never fail', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockInsert.mockImplementationOnce(() => ({
      values: () => Promise.reject(new Error('DB down')),
    }));

    await expect(
      logAudit(null, {
        action: 'package.updated',
        category: 'package',
        actorType: 'admin',
        actorId: 'admin@test.com',
        summary: 'Updated package',
      }),
    ).resolves.toBeUndefined();

    spy.mockRestore();
  });

  it('GET /api/audit-logs returns paginated results and supports no DELETE/PUT endpoints', async () => {
    const fakeRows = [
      {
        id: 1,
        action: 'package.updated',
        category: 'package',
        severity: 'info',
        actorType: 'admin',
        actorId: 'admin@test.com',
        summary: 'Updated price',
        createdAt: new Date().toISOString(),
      },
    ];

    mockSelect
      .mockReturnValueOnce({
        from: () => ({
          where: () => Promise.resolve([{ total: 1 }]),
        }),
      })
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            orderBy: () => ({
              limit: () => ({
                offset: () => Promise.resolve(fakeRows),
              }),
            }),
          }),
        }),
      });

    const res = await auditLogsRoute.request('/?page=1&limit=10&category=package&severity=info');
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.total).toBe(1);
    expect(json.page).toBe(1);
    expect(json.items).toHaveLength(1);

    const delRes = await auditLogsRoute.request('/1', { method: 'DELETE' });
    expect(delRes.status).toBe(404);
    const putRes = await auditLogsRoute.request('/1', { method: 'PUT' });
    expect(putRes.status).toBe(404);
  });
});
