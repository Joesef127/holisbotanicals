import React, { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { API_BASE } from '../lib/constants';
import type { ProductPackage } from '../types';
import { subscribeContentChange } from '../utils/contentSync';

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

const VISIBILITY_REVALIDATE_MS = 15_000;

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
  const lastFetchedRef = useRef<number>(0);

  const loadProduct = useCallback(async (productId: ProductId, bustCache = false, silent = false) => {
    const setState = productId === 'menoset' ? setMenoset : setProstanone;
    if (!silent) {
      setState((prev) => ({ ...prev, loading: true, error: null }));
    }
    try {
      const rows = await fetchProductPackages(productId, bustCache);
      lastFetchedRef.current = Date.now();
      setState({ packages: rows, loading: false, error: null });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : `Could not load ${productId} packages`;
      setState((prev) => ({
        packages: prev.packages,
        loading: false,
        error: silent && prev.packages.length > 0 ? prev.error : message,
      }));
    }
  }, []);

  useEffect(() => {
    void loadProduct('prostanone', false);
    void loadProduct('menoset', false);
  }, [loadProduct]);

  useEffect(() => {
    const unsubscribe = subscribeContentChange((event) => {
      if (event.resource !== 'packages') return;
      if (event.productId) {
        void loadProduct(event.productId, true, true);
      } else {
        void loadProduct('prostanone', true, true);
        void loadProduct('menoset', true, true);
      }
    });

    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastFetchedRef.current < VISIBILITY_REVALIDATE_MS) return;
      void loadProduct('prostanone', true, true);
      void loadProduct('menoset', true, true);
    };

    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', onVisibility);
    };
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
