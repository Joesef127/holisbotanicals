import { useCallback, useEffect, useState } from 'react';
import { API_BASE } from '../lib/constants';
import type { Testimonial } from '../types';

interface UseTestimonialsResult {
  testimonials: Testimonial[];
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

export function useTestimonials(
  productId: 'prostanone' | 'menoset' = 'prostanone',
): UseTestimonialsResult {
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadTestimonials = useCallback(
    async (bustCache = false) => {
      setLoading(true);
      setError(null);
      try {
        const url = `${API_BASE}/api/testimonials?productId=${productId}${bustCache ? `&_t=${Date.now()}` : ''}`;
        const res = await fetch(url, bustCache ? { cache: 'no-store' } : undefined);
        if (!res.ok) {
          throw new Error(`Failed to load testimonials (${res.status})`);
        }
        const rows: unknown = await res.json();
        if (!Array.isArray(rows)) {
          throw new Error('Invalid response while loading testimonials');
        }
        setTestimonials(rows as Testimonial[]);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load reviews');
      } finally {
        setLoading(false);
      }
    },
    [productId],
  );

  useEffect(() => {
    void loadTestimonials(false);
  }, [loadTestimonials]);

  const refetch = useCallback(async () => {
    await loadTestimonials(true);
  }, [loadTestimonials]);

  return { testimonials, loading, error, refetch };
}
