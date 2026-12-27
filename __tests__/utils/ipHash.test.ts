// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { hashIpAddress } from '../../server/utils/ipHash';

describe('ipHash utility', () => {
  const originalJwtSecret = process.env.JWT_SECRET;
  const originalIpHashSecret = process.env.IP_HASH_SECRET;

  beforeEach(() => {
    process.env.JWT_SECRET = 'unit-test-jwt-secret';
    delete process.env.IP_HASH_SECRET;
  });

  afterEach(() => {
    if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalJwtSecret;

    if (originalIpHashSecret === undefined) delete process.env.IP_HASH_SECRET;
    else process.env.IP_HASH_SECRET = originalIpHashSecret;
  });

  it('produces a deterministic 64-char hex HMAC hash that does not expose the raw IP', () => {
    const hash1 = hashIpAddress('203.0.113.5');
    const hash2 = hashIpAddress('203.0.113.5');
    expect(hash1).toMatch(/^[a-f0-9]{64}$/);
    expect(hash1).toBe(hash2);
    expect(hash1).not.toContain('203.0.113.5');
  });

  it('normalizes IPv4-mapped IPv6 prefixes and IPv6 casing', () => {
    expect(hashIpAddress('::ffff:203.0.113.5')).toBe(hashIpAddress('203.0.113.5'));
    expect(hashIpAddress('2001:DB8::1')).toBe(hashIpAddress('2001:db8::1'));
  });

  it('returns null for missing, blank, or unknown IPs', () => {
    expect(hashIpAddress(null)).toBeNull();
    expect(hashIpAddress(undefined)).toBeNull();
    expect(hashIpAddress('')).toBeNull();
    expect(hashIpAddress('   ')).toBeNull();
    expect(hashIpAddress('unknown')).toBeNull();
  });

  it('distinguishes different IPs and respects IP_HASH_SECRET over JWT_SECRET fallback', () => {
    const jwtFallbackA = hashIpAddress('198.51.100.1');
    const jwtFallbackB = hashIpAddress('198.51.100.2');
    expect(jwtFallbackA).not.toBe(jwtFallbackB);

    process.env.IP_HASH_SECRET = 'dedicated-ip-secret';
    const dedicatedA = hashIpAddress('198.51.100.1');
    expect(dedicatedA).toMatch(/^[a-f0-9]{64}$/);
    expect(dedicatedA).not.toBe(jwtFallbackA);
  });

  it('returns null if neither IP_HASH_SECRET nor JWT_SECRET is configured', () => {
    delete process.env.JWT_SECRET;
    delete process.env.IP_HASH_SECRET;
    expect(hashIpAddress('203.0.113.5')).toBeNull();
  });
});
