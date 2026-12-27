// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { hashIpAddress, isAlreadyHashedIp } from '../../server/utils/ipHash';
import { buildBackfillPlan } from '../../scripts/hash-existing-ips';

describe('hash-existing-ips backfill logic', () => {
  const originalJwtSecret = process.env.JWT_SECRET;
  const originalIpHashSecret = process.env.IP_HASH_SECRET;

  beforeEach(() => {
    process.env.JWT_SECRET = 'backfill-test-jwt-secret';
    delete process.env.IP_HASH_SECRET;
  });

  afterEach(() => {
    if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalJwtSecret;

    if (originalIpHashSecret === undefined) delete process.env.IP_HASH_SECRET;
    else process.env.IP_HASH_SECRET = originalIpHashSecret;
  });

  it('isAlreadyHashedIp matches only 64-char lowercase hex digests', () => {
    const validHash = hashIpAddress('203.0.113.5')!;
    expect(isAlreadyHashedIp(validHash)).toBe(true);
    expect(isAlreadyHashedIp('203.0.113.5')).toBe(false);
    expect(isAlreadyHashedIp('2001:db8::1')).toBe(false);
    expect(isAlreadyHashedIp(validHash.toUpperCase())).toBe(false);
    expect(isAlreadyHashedIp(validHash.slice(0, 63))).toBe(false);
    expect(isAlreadyHashedIp('unknown')).toBe(false);
    expect(isAlreadyHashedIp(null)).toBe(false);
  });

  it('buildBackfillPlan hashes raw IPs, nulls unknown/blank values, and skips already-hashed rows', () => {
    const existingHash = hashIpAddress('198.51.100.1')!;
    const plan = buildBackfillPlan(
      [
        { ipAddress: existingHash, count: 5 },
        { ipAddress: '203.0.113.10', count: 3 },
        { ipAddress: '::ffff:203.0.113.10', count: 2 },
        { ipAddress: '2001:DB8::1', count: 1 },
        { ipAddress: 'unknown', count: 4 },
        { ipAddress: '   ', count: 1 },
        { ipAddress: null, count: 9 },
      ],
      'hash',
    );

    expect(plan.scanned).toBe(16);
    expect(plan.alreadyHashed).toBe(5);
    expect(plan.toHash).toBe(6);
    expect(plan.toNull).toBe(5);
    expect(plan.updates).toHaveLength(5);

    const byRaw = new Map(plan.updates.map((u) => [u.rawIp, u.nextValue]));
    expect(byRaw.has(existingHash)).toBe(false);
    expect(byRaw.get('203.0.113.10')).toBe(hashIpAddress('203.0.113.10'));
    expect(byRaw.get('::ffff:203.0.113.10')).toBe(hashIpAddress('203.0.113.10'));
    expect(byRaw.get('2001:DB8::1')).toBe(hashIpAddress('2001:db8::1'));
    expect(byRaw.get('unknown')).toBeNull();
    expect(byRaw.get('   ')).toBeNull();
  });

  it('buildBackfillPlan in null mode nulls all unhashed values and skips already-hashed rows', () => {
    const existingHash = hashIpAddress('198.51.100.1')!;
    const plan = buildBackfillPlan(
      [
        { ipAddress: existingHash, count: 2 },
        { ipAddress: '203.0.113.10', count: 7 },
      ],
      'null',
    );

    expect(plan.scanned).toBe(9);
    expect(plan.alreadyHashed).toBe(2);
    expect(plan.toHash).toBe(0);
    expect(plan.toNull).toBe(7);
    expect(plan.updates).toEqual([
      { rawIp: '203.0.113.10', nextValue: null, count: 7 },
    ]);
  });
});
