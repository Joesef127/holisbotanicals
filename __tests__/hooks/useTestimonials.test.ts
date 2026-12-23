import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useTestimonials } from '../../hooks/useTestimonials';

describe('useTestimonials Hook', () => {
  beforeEach(() => {
    global.fetch = vi.fn();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should initialize empty with loading=true and fetch Prostanone testimonials from API', async () => {
    const mockTestimonials = [
      { id: 1, name: 'John D.', text: 'Great supplement', rating: 5, age: null, location: null },
    ];
    (global.fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => mockTestimonials,
    });

    const { result } = renderHook(() => useTestimonials());
    expect(result.current.testimonials).toEqual([]);
    expect(result.current.loading).toBe(true);

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(global.fetch).toHaveBeenCalledWith(expect.stringContaining('productId=prostanone'), undefined);
    expect(result.current.testimonials).toEqual(mockTestimonials);
    expect(result.current.error).toBeNull();
  });

  it('should fetch Menoset testimonials with productId=menoset', async () => {
    const mockMenoset = [
      { id: 101, name: 'Amina B.', text: 'Menoset works great', rating: 5, productId: 'menoset', age: null, location: 'Lagos' },
    ];
    (global.fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => mockMenoset,
    });

    const { result } = renderHook(() => useTestimonials('menoset'));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(global.fetch).toHaveBeenCalledWith(expect.stringContaining('productId=menoset'), undefined);
    expect(result.current.testimonials).toEqual(mockMenoset);
  });

  it('should expose error and keep empty array when API call fails (no hardcoded fallback)', async () => {
    (global.fetch as any).mockRejectedValueOnce(new Error('Network error'));

    const { result } = renderHook(() => useTestimonials('menoset'));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.testimonials).toEqual([]);
    expect(result.current.error).toBe('Network error');
  });
});
