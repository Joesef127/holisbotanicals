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

  it('logAudit stores a keyed HMAC hash instead of the raw IP address', async () => {
    let insertedRow: Record<string, unknown> | null = null;
    mockInsert.mockImplementationOnce(() => ({
      values: (row: Record<string, unknown>) => {
        insertedRow = row;
        return Promise.resolve();
      },
    }));

    const fakeContext = {
      req: {
        header: (name: string) => {
          const lower = name.toLowerCase();
          if (lower === 'x-forwarded-for') return '203.0.113.42, 10.0.0.1';
          if (lower === 'user-agent') return 'Vitest Browser';
          return undefined;
        },
      },
    } as unknown as Parameters<typeof logAudit>[0];

    await logAudit(fakeContext, {
      action: 'auth.login',
      category: 'auth',
      actorType: 'admin',
      actorId: 'admin@test.com',
      summary: 'Admin login',
    });

    expect(insertedRow).not.toBeNull();
    const storedIp = (insertedRow as unknown as Record<string, unknown>).ipAddress;
    expect(typeof storedIp).toBe('string');
    expect(storedIp).toMatch(/^[a-f0-9]{64}$/);
    expect(storedIp).not.toContain('203.0.113.42');
  });

  it('GET /api/audit-logs omits ipAddress from returned items and supports no DELETE/PUT endpoints', async () => {
    const fakeRows = [
      {
        id: 1,
        action: 'package.updated',
        category: 'package',
        severity: 'info',
        actorType: 'admin',
        actorId: 'admin@test.com',
        summary: 'Updated price',
        ipAddress: 'should-be-stripped',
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
    expect('ipAddress' in json.items[0]).toBe(false);

    const delRes = await auditLogsRoute.request('/1', { method: 'DELETE' });
    expect(delRes.status).toBe(404);
    const putRes = await auditLogsRoute.request('/1', { method: 'PUT' });
    expect(putRes.status).toBe(404);
  });

  it('GET /api/audit-logs/export omits IP Address column and values from CSV', async () => {
    const fakeRows = [
      {
        id: 7,
        action: 'auth.login',
        category: 'auth',
        severity: 'info',
        actorType: 'admin',
        actorId: 'admin@test.com',
        entityType: 'session',
        entityId: 'sess-7',
        summary: 'Admin signed in',
        ipAddress: '203.0.113.99',
        createdAt: new Date('2026-12-27T10:00:00.000Z'),
      },
    ];

    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          orderBy: () => ({
            limit: () => Promise.resolve(fakeRows),
          }),
        }),
      }),
    });

    const res = await auditLogsRoute.request('/export');
    expect(res.status).toBe(200);
    const csv = await res.text();
    const [header, row] = csv.split('\n');
    expect(header).not.toContain('IP Address');
    expect(row).toContain('Admin signed in');
    expect(row).not.toContain('203.0.113.99');
  });
});
