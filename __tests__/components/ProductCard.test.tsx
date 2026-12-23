import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';
import ProductCard from '../../components/new-home/ProductCard';
import { productCardsData, getLowestPackagePrice } from '../../lib/data';

describe('ProductCard dynamic lowest starting price', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    global.IntersectionObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof IntersectionObserver;
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('getLowestPackagePrice returns null for empty arrays and minimum price for unsorted arrays', () => {
    expect(getLowestPackagePrice([])).toBeNull();
    expect(
      getLowestPackagePrice([
        { id: 'a', name: 'A', containers: 3, price: 45000, description: '' },
        { id: 'b', name: 'B', containers: 1, price: 18500, description: '' },
        { id: 'c', name: 'C', containers: 6, price: 77000, description: '' },
      ]),
    ).toBe(18500);
  });

  it('does not show a hardcoded price while loading', () => {
    global.fetch = vi.fn(() => new Promise(() => {})) as typeof fetch;

    render(
      <MemoryRouter>
        <ProductCard product={productCardsData[0]} />
      </MemoryRouter>,
    );

    expect(screen.getByText(/Loading price/i)).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('₦15,000');
  });

  it('displays the lowest live price from /api/packages/<productId> even when unsorted', async () => {
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => [
        { id: 'menoset-essentials', name: 'Essentials', containers: 3, price: 45000, description: '' },
        { id: 'menoset-starter', name: 'Starter', containers: 1, price: 18500, description: '' },
        { id: 'menoset-wellness', name: 'Wellness', containers: 6, price: 77000, description: '' },
      ],
    });

    render(
      <MemoryRouter>
        <ProductCard product={productCardsData[0]} />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/₦18,500/)).toBeInTheDocument();
    });
  });

  it('displays "—" cleanly instead of hardcoded price when fetch fails', async () => {
    global.fetch = vi.fn().mockRejectedValueOnce(new Error('network error'));

    render(
      <MemoryRouter>
        <ProductCard product={productCardsData[1]} />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(document.body.textContent).toContain('—');
    });
    expect(document.body.textContent).not.toContain('₦15,000');
    expect(document.body.textContent).not.toContain('Infinity');
    expect(document.body.textContent).not.toContain('NaN');
  });
});
