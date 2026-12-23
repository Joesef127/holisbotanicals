import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';
import { AppProvider } from '../../context/AppContext';
import { ModalProvider } from '../../context/ModalContext';
import { useFinalCTAForm } from '../../hooks/useFinalCTAForm';
import type { ProductPackage } from '../../types';

const MOCK_PACKAGES: ProductPackage[] = [
  {
    id: 'starter',
    name: 'Starter Pack',
    containers: 1,
    price: 15000,
    originalPrice: 15000,
    description: '1 Pack · 20 Days Supply',
  },
  {
    id: 'most-valuable',
    name: 'Most Valuable Package',
    containers: 3,
    price: 39000,
    originalPrice: 45000,
    description: '3 Packs · 2 Full Months',
    badge: 'RECOMMENDED',
  },
];

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>();
  return { ...actual, useNavigate: () => vi.fn() };
});

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(window, 'alert').mockImplementation(() => {});
  vi.spyOn(global, 'fetch').mockResolvedValue({
    ok: true,
    json: async () => ({ orderId: 'CTA-1', paymentReference: 'PR-1', totalAmount: 39000 }),
  } as Response);
  (global as any).window.Korapay = { initialize: vi.fn() };
});

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <MemoryRouter>
    <AppProvider>
      <ModalProvider>{children}</ModalProvider>
    </AppProvider>
  </MemoryRouter>
);

describe('useFinalCTAForm', () => {
  it('form starts with empty firstName and state="Lagos"', () => {
    const { result } = renderHook(() => useFinalCTAForm(MOCK_PACKAGES), { wrapper });
    expect(result.current.form.firstName).toBe('');
    expect(result.current.form.state).toBe('Lagos');
  });

  it('paymentMethod starts as null', () => {
    const { result } = renderHook(() => useFinalCTAForm(MOCK_PACKAGES), { wrapper });
    expect(result.current.paymentMethod).toBeNull();
  });

  it('default package is the RECOMMENDED one', () => {
    const { result } = renderHook(() => useFinalCTAForm(MOCK_PACKAGES), { wrapper });
    expect(result.current.selectedPkg?.id).toBe('most-valuable');
  });

  it('updates stale packageId when packages change or recommended is removed', async () => {
    const { result, rerender } = renderHook(
      ({ pkgs }: { pkgs: ProductPackage[] }) => useFinalCTAForm(pkgs),
      { wrapper, initialProps: { pkgs: [] as ProductPackage[] } },
    );

    expect(result.current.selectedPkg).toBeNull();
    rerender({ pkgs: [MOCK_PACKAGES[0]] });

    await waitFor(() => {
      expect(result.current.form.packageId).toBe('starter');
      expect(result.current.selectedPkg?.id).toBe('starter');
    });
  });

  it('deliveryFee is 0 for default state (Lagos)', () => {
    const { result } = renderHook(() => useFinalCTAForm(MOCK_PACKAGES), { wrapper });
    expect(result.current.deliveryFee).toBe(0);
  });

  it('deliveryLabel contains "FREE" for Lagos', () => {
    const { result } = renderHook(() => useFinalCTAForm(MOCK_PACKAGES), { wrapper });
    expect(result.current.deliveryLabel).toMatch(/FREE/i);
  });

  it('total = selectedPkg.price + deliveryFee', () => {
    const { result } = renderHook(() => useFinalCTAForm(MOCK_PACKAGES), { wrapper });
    expect(result.current.total).toBe(
      result.current.selectedPkg!.price + result.current.deliveryFee,
    );
  });

  it('deliveryFee > 0 when state is changed to Rivers', () => {
    const { result } = renderHook(() => useFinalCTAForm(MOCK_PACKAGES), { wrapper });
    act(() => {
      result.current.handleChange({
        target: { name: 'state', value: 'Rivers' },
      } as React.ChangeEvent<HTMLSelectElement>);
    });
    expect(result.current.deliveryFee).toBeGreaterThan(0);
  });

  it('deliveryLabel mentions "Delivery fee" when state is non-Lagos', () => {
    const { result } = renderHook(() => useFinalCTAForm(MOCK_PACKAGES), { wrapper });
    act(() => {
      result.current.handleChange({
        target: { name: 'state', value: 'Kano' },
      } as React.ChangeEvent<HTMLSelectElement>);
    });
    expect(result.current.deliveryLabel).toMatch(/Delivery fee/i);
  });

  it('selectedPkg updates when packageId changes', () => {
    const { result } = renderHook(() => useFinalCTAForm(MOCK_PACKAGES), { wrapper });
    act(() => {
      result.current.handleChange({
        target: { name: 'packageId', value: 'starter' },
      } as React.ChangeEvent<HTMLSelectElement>);
    });
    expect(result.current.selectedPkg?.id).toBe('starter');
  });

  it('inputClass returns red variant when field has an error', async () => {
    const { result } = renderHook(() => useFinalCTAForm(MOCK_PACKAGES), { wrapper });
    act(() => {
      result.current.handleSubmit({
        preventDefault: () => {},
      } as React.FormEvent);
    });
    await waitFor(() => {
      expect(result.current.fieldErrors.firstName).toBeDefined();
    });
    expect(result.current.inputClass('firstName')).toContain('border-red-400');
  });

  it('sends expectedTotal to POST /api/orders and triggers refetch on 409 PRICE_CHANGED', async () => {
    const onRefetchPackages = vi.fn().mockResolvedValue(undefined);
    vi.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 409,
      json: async () => ({ code: 'PRICE_CHANGED', totalAmount: 45000 }),
    } as Response);

    const { result } = renderHook(
      () => useFinalCTAForm(MOCK_PACKAGES, { onRefetchPackages }),
      { wrapper },
    );

    act(() => {
      result.current.setPaymentMethod('cod');
      result.current.handleChange({ target: { name: 'firstName', value: 'Chidi' } } as any);
      result.current.handleChange({ target: { name: 'lastName', value: 'Okonkwo' } } as any);
      result.current.handleChange({ target: { name: 'phone', value: '08012345678' } } as any);
      result.current.handleChange({ target: { name: 'address', value: '12 Adeola Odeku Street, Lagos' } } as any);
    });

    await act(async () => {
      await result.current.handleSubmit({ preventDefault: () => {} } as React.FormEvent);
    });

    expect(global.fetch).toHaveBeenCalledTimes(1);
    const body = JSON.parse((global.fetch as any).mock.calls[0][1].body);
    expect(body.expectedTotal).toBe(39000);
    expect(onRefetchPackages).toHaveBeenCalledTimes(1);
    expect(result.current.loading).toBe(false);
  });
});
