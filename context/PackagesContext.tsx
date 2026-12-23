import React, { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { API_BASE } from '../lib/constants';
import type { ProductPackage } from '../types';

export type ProductId = 'prostanone' | 'menoset';

export interface ProductPackagesState {
  packages: ProductPackage[];
  loading: boolean;
  error: string | null;
}

export interface PackagesContextValue {
  prostanone: ProductPackagesState;
  menoset: ProductPackagesState;
  allPackages: ProductPackage[];
  loading: boolean;
  error: string | null;
  refetch: (productId?: ProductId) => Promise<void>;
}

const INITIAL_STATE: ProductPackagesState = {
  packages: [],
  loading: true,
  error: null,
};

export const PackagesContext = createContext<PackagesContextValue | null>(null);

export async function fetchProductPackages(
  productId: ProductId,
  bustCache = false,
): Promise<ProductPackage[]> {
  const url = `${API_BASE}/api/packages/${productId}${bustCache ? `?_t=${Date.now()}` : ''}`;
  const res = await fetch(url, bustCache ? { cache: 'no-store' } : undefined);
  if (!res.ok) {
    throw new Error(`Failed to load ${productId} packages (${res.status})`);
  }
  const rows: unknown = await res.json();
  if (!Array.isArray(rows)) {
    throw new Error(`Invalid response while loading ${productId} packages`);
  }
  return rows as ProductPackage[];
}

export const PackagesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [prostanone, setProstanone] = useState<ProductPackagesState>(INITIAL_STATE);
  const [menoset, setMenoset] = useState<ProductPackagesState>(INITIAL_STATE);

  const loadProduct = useCallback(async (productId: ProductId, bustCache = false) => {
    const setState = productId === 'menoset' ? setMenoset : setProstanone;
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const rows = await fetchProductPackages(productId, bustCache);
      setState({ packages: rows, loading: false, error: null });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : `Could not load ${productId} packages`;
      setState((prev) => ({
        packages: prev.packages,
        loading: false,
        error: message,
      }));
    }
  }, []);

  useEffect(() => {
    void loadProduct('prostanone', false);
    void loadProduct('menoset', false);
  }, [loadProduct]);

  const refetch = useCallback(
    async (productId?: ProductId) => {
      if (productId) {
        await loadProduct(productId, true);
        return;
      }
      await Promise.all([loadProduct('prostanone', true), loadProduct('menoset', true)]);
    },
    [loadProduct],
  );

  const allPackages = useMemo(
    () => [...prostanone.packages, ...menoset.packages],
    [prostanone.packages, menoset.packages],
  );

  const loading = prostanone.loading || menoset.loading;
  const error = prostanone.error || menoset.error;

  const value = useMemo<PackagesContextValue>(
    () => ({ prostanone, menoset, allPackages, loading, error, refetch }),
    [prostanone, menoset, allPackages, loading, error, refetch],
  );

  return <PackagesContext.Provider value={value}>{children}</PackagesContext.Provider>;
};
