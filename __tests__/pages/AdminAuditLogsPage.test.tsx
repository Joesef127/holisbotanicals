import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';
import AdminAuditLogsPage from '../../pages/admin/AdminAuditLogsPage';

const sampleLog = {
  id: 42,
  action: 'auth.login',
  category: 'auth',
  severity: 'info',
  actorType: 'admin',
  actorId: 'admin@holisbotanicals.com',
  entityType: 'session',
  entityId: 'sess-1',
  summary: 'Admin signed in successfully',
  metadata: null,
  ipAddress: '203.0.113.77',
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0',
  createdAt: '2026-12-27T10:00:00.000Z',
};

describe('AdminAuditLogsPage pagination and IP hiding', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('defaults to limit=10, paginates with page size selector, and hides IP addresses from UI', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = new URL(String(input), 'http://localhost');
      const page = Number(url.searchParams.get('page') ?? 1);
      const limit = Number(url.searchParams.get('limit') ?? 10);
      const total = 40;
      return Promise.resolve({
        ok: true,
        json: async () => ({
          items: [sampleLog],
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        }),
      } as Response);
    });

    render(
      <MemoryRouter>
        <AdminAuditLogsPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Admin signed in successfully')).toBeInTheDocument();
    });

    // Initial request uses page=1 and limit=10
    const firstUrl = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost');
    expect(firstUrl.searchParams.get('page')).toBe('1');
    expect(firstUrl.searchParams.get('limit')).toBe('10');

    // IP address is not rendered in collapsed view
    expect(screen.queryByText(/203\.0\.113\.77/)).not.toBeInTheDocument();

    // Expand log row and verify IP address is still not rendered
    fireEvent.click(screen.getByText('Admin signed in successfully'));
    expect(screen.getByText('Resource')).toBeInTheDocument();
    expect(screen.getByText('Device')).toBeInTheDocument();
    expect(screen.queryByText(/IP Address/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/203\.0\.113\.77/)).not.toBeInTheDocument();

    // Change items per page to 25 -> requests page=1&limit=25
    const pageSizeSelect = screen.getByLabelText('Items per page');
    expect(pageSizeSelect).toHaveValue('10');
    fireEvent.change(pageSizeSelect, { target: { value: '25' } });

    await waitFor(() => {
      const lastUrl = new URL(
        String(fetchMock.mock.calls[fetchMock.mock.calls.length - 1][0]),
        'http://localhost',
      );
      expect(lastUrl.searchParams.get('page')).toBe('1');
      expect(lastUrl.searchParams.get('limit')).toBe('25');
    });

    // Click Next -> requests page=2&limit=25
    fireEvent.click(screen.getByRole('button', { name: /next/i }));

    await waitFor(() => {
      const lastUrl = new URL(
        String(fetchMock.mock.calls[fetchMock.mock.calls.length - 1][0]),
        'http://localhost',
      );
      expect(lastUrl.searchParams.get('page')).toBe('2');
      expect(lastUrl.searchParams.get('limit')).toBe('25');
    });
  });
});
