import React, { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { API_BASE } from '../lib/constants';
import type { Testimonial } from '../types';
import { subscribeContentChange } from '../utils/contentSync';

export type TestimonialProductId = 'prostanone' | 'menoset';

export interface ProductTestimonialsState {
  testimonials: Testimonial[];
  loading: boolean;
  error: string | null;
}

export interface TestimonialsContextValue {
  prostanone: ProductTestimonialsState;
  menoset: ProductTestimonialsState;
  loading: boolean;
  error: string | null;
  refetch: (productId?: TestimonialProductId) => Promise<void>;
}

const INITIAL_STATE: ProductTestimonialsState = {
  testimonials: [],
  loading: true,
  error: null,
};

const VISIBILITY_REVALIDATE_MS = 15_000;

export const TestimonialsContext = createContext<TestimonialsContextValue | null>(null);

export async function fetchProductTestimonials(
  productId: TestimonialProductId,
  bustCache = false,
): Promise<Testimonial[]> {
  const url = `${API_BASE}/api/testimonials?productId=${productId}${bustCache ? `&_t=${Date.now()}` : ''}`;
  const res = await fetch(url, bustCache ? { cache: 'no-store' } : undefined);
  if (!res.ok) {
    throw new Error(`Failed to load testimonials (${res.status})`);
  }
  const rows: unknown = await res.json();
  if (!Array.isArray(rows)) {
    throw new Error('Invalid response while loading testimonials');
  }
  return rows as Testimonial[];
}

export const TestimonialsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [prostanone, setProstanone] = useState<ProductTestimonialsState>(INITIAL_STATE);
  const [menoset, setMenoset] = useState<ProductTestimonialsState>(INITIAL_STATE);
  const lastFetchedRef = useRef<number>(0);

  const loadProduct = useCallback(
    async (productId: TestimonialProductId, bustCache = false, silent = false) => {
      const setState = productId === 'menoset' ? setMenoset : setProstanone;
      if (!silent) {
        setState((prev) => ({ ...prev, loading: true, error: null }));
      }
      try {
        const rows = await fetchProductTestimonials(productId, bustCache);
        lastFetchedRef.current = Date.now();
        setState({ testimonials: rows, loading: false, error: null });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Could not load reviews';
        setState((prev) => ({
          testimonials: prev.testimonials,
          loading: false,
          error: silent && prev.testimonials.length > 0 ? prev.error : message,
        }));
      }
    },
    [],
  );

  useEffect(() => {
    void loadProduct('prostanone', false);
    void loadProduct('menoset', false);
  }, [loadProduct]);

  useEffect(() => {
    const unsubscribe = subscribeContentChange((event) => {
      if (event.resource !== 'testimonials') return;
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
    async (productId?: TestimonialProductId) => {
      if (productId) {
        await loadProduct(productId, true);
        return;
      }
      await Promise.all([loadProduct('prostanone', true), loadProduct('menoset', true)]);
    },
    [loadProduct],
  );

  const loading = prostanone.loading || menoset.loading;
  const error = prostanone.error || menoset.error;

  const value = useMemo<TestimonialsContextValue>(
    () => ({ prostanone, menoset, loading, error, refetch }),
    [prostanone, menoset, loading, error, refetch],
  );

  return <TestimonialsContext.Provider value={value}>{children}</TestimonialsContext.Provider>;
};
