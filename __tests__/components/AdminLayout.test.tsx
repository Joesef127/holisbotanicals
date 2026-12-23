import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import React from 'react';
import AdminLayout from '../../components/admin/AdminLayout';

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    isAdmin: true,
    adminEmail: 'admin@holisbotanicals.com',
    logout: vi.fn().mockResolvedValue(undefined),
  }),
}));

vi.mock('../../hooks/usePackages', () => ({
  useAllPackages: () => ({ packages: [{ id: 'p1' }, { id: 'p2' }], loading: false, error: null, refetch: vi.fn() }),
}));

vi.mock('../../hooks/useTestimonials', () => ({
  useTestimonials: () => ({ testimonials: [{ id: 1 }], loading: false, error: null, refetch: vi.fn() }),
}));

describe('AdminLayout collapsible sidebar', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders all 6 admin navigation items and persists collapse state in localStorage', () => {
    render(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<div>Analytics Body</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Analytics')).toBeInTheDocument();
    expect(screen.getByText('Packages')).toBeInTheDocument();
    expect(screen.getByText('Reviews')).toBeInTheDocument();
    expect(screen.getByText('Blog Posts')).toBeInTheDocument();
    expect(screen.getByText('Audit Logs')).toBeInTheDocument();
    expect(screen.getByText('Settings')).toBeInTheDocument();
    expect(screen.getByText('Analytics Body')).toBeInTheDocument();

    const collapseBtn = screen.getByRole('button', { name: /collapse sidebar/i });
    fireEvent.click(collapseBtn);

    expect(localStorage.getItem('holis_admin_sidebar_collapsed')).toBe('true');
    expect(screen.getByRole('button', { name: /expand sidebar/i })).toBeInTheDocument();
    expect(screen.queryByText('Analytics')).not.toBeInTheDocument();
  });
});
