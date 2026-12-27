import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';
import AdminLogin from '../../pages/AdminLogin';

const mockLogin = vi.fn();
const mockVerifyToken = vi.fn();

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    isAdmin: false,
    adminEmail: null,
    isLoading: false,
    twoFactorEnabled: false,
    twoFactorMethod: null,
    login: mockLogin,
    verifyToken: mockVerifyToken,
    logout: vi.fn(),
  }),
}));

describe('AdminLogin loading state', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows loading indicator and disables inputs/button while sign-in is pending, then clears on error', async () => {
    let resolveLogin!: (value: { success: boolean; error?: string }) => void;
    mockLogin.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveLogin = resolve;
        }),
    );

    render(
      <MemoryRouter>
        <AdminLogin />
      </MemoryRouter>,
    );

    const emailInput = screen.getByPlaceholderText('admin@example.com');
    const passwordInput = screen.getByPlaceholderText('••••••••');
    const submitButton = screen.getByRole('button', { name: /sign in/i });

    fireEvent.change(emailInput, { target: { value: 'admin@holisbotanicals.com' } });
    fireEvent.change(passwordInput, { target: { value: 'secret123' } });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /signing in/i })).toBeDisabled();
    });
    expect(emailInput).toBeDisabled();
    expect(passwordInput).toBeDisabled();
    expect(screen.getByRole('button', { name: /signing in/i })).toHaveAttribute('aria-busy', 'true');

    resolveLogin({ success: false, error: 'Invalid credentials' });

    await waitFor(() => {
      expect(screen.getByText('Invalid credentials')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /^sign in$/i })).toBeEnabled();
    expect(emailInput).toBeEnabled();
    expect(passwordInput).toBeEnabled();
  });
});
