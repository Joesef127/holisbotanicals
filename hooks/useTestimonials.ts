import { useCallback, useContext, useEffect, useState } from 'react';
import {
  TestimonialsContext,
  fetchProductTestimonials,
  type TestimonialProductId,
} from '../context/TestimonialsContext';
import type { Testimonial } from '../types';

export interface UseTestimonialsResult {
  testimonials: Testimonial[];
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

export function useTestimonials(
  productId: TestimonialProductId = 'prostanone',
): UseTestimonialsResult {
  const ctx = useContext(TestimonialsContext);

  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStandalone = useCallback(
    async (bustCache = false) => {
      setLoading(true);
      setError(null);
      try {
        const rows = await fetchProductTestimonials(productId, bustCache);
        setTestimonials(rows);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load reviews');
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
      testimonials: state.testimonials,
      loading: state.loading,
      error: state.error,
      refetch: refetchCtx,
    };
  }

  return { testimonials, loading, error, refetch: refetchStandalone };
}
