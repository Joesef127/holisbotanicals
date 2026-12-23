import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import React from 'react';
import { usePackages } from '../../hooks/usePackages';
import { PackagesProvider } from '../../context/PackagesContext';

describe('usePackages Hook', () => {
  beforeEach(() => {
    global.fetch = vi.fn();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should initialize with empty packages, loading=true, and error=null', () => {
    (global.fetch as any).mockImplementationOnce(() => new Promise(() => {}));
    const { result } = renderHook(() => usePackages());

    expect(result.current.loading).toBe(true);
    expect(result.current.packages).toEqual([]);
    expect(result.current.error).toBeNull();
  });

  it('should fetch packages from API', async () => {
    const mockPackages = [
      { id: '1', name: 'Basic', containers: 1, price: 15000, description: '1 Pack' },
      { id: '2', name: 'Premium', containers: 3, price: 35000, description: '3 Packs' },
    ];

    (global.fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => mockPackages,
    });

    const { result } = renderHook(() => usePackages());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.packages).toEqual(mockPackages);
    expect(result.current.error).toBeNull();
  });

  it('should set error and keep packages empty when API rejects (no hardcoded fallback)', async () => {
    (global.fetch as any).mockRejectedValueOnce(new Error('API Error'));

    const { result } = renderHook(() => usePackages());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.packages).toEqual([]);
    expect(result.current.error).toBe('API Error');
  });

  it('should set error and keep packages empty on non-ok API response', async () => {
    (global.fetch as any).mockResolvedValueOnce({
      ok: false,
      status: 500,
    });

    const { result } = renderHook(() => usePackages());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.packages).toEqual([]);
    expect(result.current.error).toMatch(/500/);
  });

  it('should set error on invalid non-array API response', async () => {
    (global.fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => null,
    });

    const { result } = renderHook(() => usePackages());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.packages).toEqual([]);
    expect(result.current.error).toMatch(/Invalid response/i);
  });

  it('should bust cache when refetch is called', async () => {
    const initial = [{ id: '1', name: 'Old', containers: 1, price: 15000, description: '' }];
    const updated = [{ id: '1', name: 'New', containers: 1, price: 18000, description: '' }];

    (global.fetch as any)
      .mockResolvedValueOnce({ ok: true, json: async () => initial })
      .mockResolvedValueOnce({ ok: true, json: async () => updated });

    const { result } = renderHook(() => usePackages());

    await waitFor(() => {
      expect(result.current.packages).toEqual(initial);
    });

    await act(async () => {
      await result.current.refetch();
    });

    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect((global.fetch as any).mock.calls[1][0]).toMatch(/\?_t=\d+/);
    expect((global.fetch as any).mock.calls[1][1]).toEqual({ cache: 'no-store' });
    expect(result.current.packages).toEqual(updated);
  });

  it('should call dedicated menoset endpoint', async () => {
    const mockPackages = [{ id: 'menoset-test', name: 'Menoset Test', containers: 1, price: 15000, description: '' }];
    (global.fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => mockPackages,
    });

    const { result } = renderHook(() => usePackages('menoset'));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(global.fetch).toHaveBeenCalledWith(expect.stringContaining('/api/packages/menoset'), undefined);
    expect(result.current.packages).toEqual(mockPackages);
  });

  it('should share fetched packages across multiple consumers inside PackagesProvider with one fetch per product', async () => {
    const pros = [{ id: 'starter', name: 'Starter', containers: 1, price: 16000, description: '' }];
    const meno = [{ id: 'menoset-starter', name: 'Menoset Starter', containers: 1, price: 17000, description: '' }];

    (global.fetch as any).mockImplementation((url: string) => {
      if (url.includes('/api/packages/menoset')) {
        return Promise.resolve({ ok: true, json: async () => meno });
      }
      return Promise.resolve({ ok: true, json: async () => pros });
    });

    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(PackagesProvider, null, children);

    const { result } = renderHook(
      () => ({
        pros1: usePackages('prostanone'),
        pros2: usePackages('prostanone'),
        meno: usePackages('menoset'),
      }),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.pros1.loading).toBe(false);
      expect(result.current.meno.loading).toBe(false);
    });

    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(result.current.pros1.packages).toEqual(pros);
    expect(result.current.pros2.packages).toEqual(pros);
    expect(result.current.meno.packages).toEqual(meno);
  });
});
