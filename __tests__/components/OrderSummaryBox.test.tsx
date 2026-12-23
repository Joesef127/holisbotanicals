import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import OrderSummaryBox from '../../components/prostanone/OrderSummaryBox.tsx';
import type { ProductPackage } from '../../types';

const pkg: ProductPackage = {
  id: 'starter',
  name: 'Starter Pack',
  containers: 1,
  price: 15000,
  originalPrice: 15000,
  description: '1 Pack · 20 Days Supply',
};

describe('OrderSummaryBox component', () => {
  it('shows loading placeholder when loading or pkg is null', () => {
    render(
      <OrderSummaryBox
        pkg={null}
        deliveryFee={0}
        total={0}
        deliveryLabel="FREE delivery in your area!"
        loading
      />,
    );
    expect(screen.getByText(/Loading latest prices/i)).toBeInTheDocument();
  });

  it('shows the package name', () => {
    render(
      <OrderSummaryBox
        pkg={pkg}
        deliveryFee={0}
        total={pkg.price}
        deliveryLabel="FREE delivery in your area!"
      />,
    );
    expect(screen.getByText(pkg.name)).toBeInTheDocument();
  });

  it('shows "FREE" badge when deliveryFee is 0', () => {
    render(
      <OrderSummaryBox
        pkg={pkg}
        deliveryFee={0}
        total={pkg.price}
        deliveryLabel="FREE delivery in your area!"
      />,
    );
    expect(screen.getByText('FREE')).toBeInTheDocument();
  });

  it('shows the delivery fee amount when deliveryFee is > 0', () => {
    render(
      <OrderSummaryBox
        pkg={pkg}
        deliveryFee={8000}
        total={pkg.price + 8000}
        deliveryLabel="Delivery fee: ₦8,000 (2–5 working days)"
      />,
    );
    expect(screen.getByText('₦8,000')).toBeInTheDocument();
  });

  it('shows the correct formatted total', () => {
    const total = pkg.price + 8000; // 23,000
    render(
      <OrderSummaryBox
        pkg={pkg}
        deliveryFee={8000}
        total={total}
        deliveryLabel="Delivery fee: ₦8,000 (2–5 working days)"
      />,
    );
    expect(screen.getByText(`₦${total.toLocaleString()}`)).toBeInTheDocument();
  });

  it('renders the deliveryLabel text', () => {
    render(
      <OrderSummaryBox
        pkg={pkg}
        deliveryFee={0}
        total={pkg.price}
        deliveryLabel="FREE delivery in your area!"
      />,
    );
    expect(screen.getByText('FREE delivery in your area!')).toBeInTheDocument();
  });
});
