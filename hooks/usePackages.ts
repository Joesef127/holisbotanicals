import { useCallback, useContext, useEffect, useState } from 'react';
import {
  PackagesContext,
  fetchProductPackages,
  type ProductId,
} from '../context/PackagesContext';
import type { ProductPackage } from '../types';

export interface UsePackagesResult {
  packages: ProductPackage[];
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

export interface UseAllPackagesResult {
  packages: ProductPackage[];
  prostanone: ProductPackage[];
  menoset: ProductPackage[];
  loading: boolean;
  error: string | null;
  refetch: (productId?: ProductId) => Promise<void>;
}

export function usePackages(productId: ProductId = 'prostanone'): UsePackagesResult {
  const ctx = useContext(PackagesContext);

  const [packages, setPackages] = useState<ProductPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStandalone = useCallback(
    async (bustCache = false) => {
      setLoading(true);
      setError(null);
      try {
        const rows = await fetchProductPackages(productId, bustCache);
        setPackages(rows);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : `Could not load ${productId} packages`);
      } finally {
        setLoading(false);
      }
    },
    [productId],
  );

  useEffect(() => {
    if (ctx) return;
    void loadStandalone(false);
  }, [ctx, loadStandalone]);

  const refetchStandalone = useCallback(async () => {
    await loadStandalone(true);
  }, [loadStandalone]);

  const refetchCtx = useCallback(async () => {
    if (!ctx) return;
    await ctx.refetch(productId);
  }, [ctx, productId]);

  if (ctx) {
    const state = ctx[productId];
    return {
      packages: state.packages,
      loading: state.loading,
      error: state.error,
      refetch: refetchCtx,
    };
  }

  return { packages, loading, error, refetch: refetchStandalone };
}

export function useAllPackages(): UseAllPackagesResult {
  const ctx = useContext(PackagesContext);

  const [prostanone, setProstanone] = useState<ProductPackage[]>([]);
  const [menoset, setMenoset] = useState<ProductPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStandalone = useCallback(async (target?: ProductId, bustCache = false) => {
    setLoading(true);
    setError(null);
    try {
      if (target) {
        const rows = await fetchProductPackages(target, bustCache);
        if (target === 'menoset') setMenoset(rows);
        else setProstanone(rows);
      } else {
        const [pros, meno] = await Promise.all([
          fetchProductPackages('prostanone', bustCache),
          fetchProductPackages('menoset', bustCache),
        ]);
        setProstanone(pros);
        setMenoset(meno);
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load packages');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (ctx) return;
    void loadStandalone(undefined, false);
  }, [ctx, loadStandalone]);

  const refetchStandalone = useCallback(
    async (target?: ProductId) => {
      await loadStandalone(target, true);
    },
    [loadStandalone],
  );

  if (ctx) {
    return {
      packages: ctx.allPackages,
      prostanone: ctx.prostanone.packages,
      menoset: ctx.menoset.packages,
      loading: ctx.loading,
      error: ctx.error,
      refetch: ctx.refetch,
    };
  }

  return {
    packages: [...prostanone, ...menoset],
    prostanone,
    menoset,
    loading,
    error,
    refetch: refetchStandalone,
  };
}
