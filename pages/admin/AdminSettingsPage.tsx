import React from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, UserCheck } from 'lucide-react';
import { useSeoMeta } from '../../hooks/useSeoMeta';
import { useAuth } from '../../context/AuthContext';
import Admin2FASetup from '../../components/admin/Admin2FASetup';

const AdminSettingsPage: React.FC = () => {
  useSeoMeta({
    title: 'Admin Settings | Holis Botanicals',
    description: 'Restricted access.',
    url: '/admin/settings',
    noindex: true,
  });

  const navigate = useNavigate();
  const { adminEmail, twoFactorEnabled, twoFactorMethod, logout } = useAuth();

  const handleLogout = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-text">Settings &amp; Security</h1>
        <p className="text-sm text-text-muted mt-1">
          Manage your administrator account and two-factor authentication settings.
        </p>
      </div>

      {/* Account Card */}
      <div className="bg-white border border-border rounded-2xl shadow-xs p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <UserCheck className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-text-muted">
              Administrator Account
            </p>
            <p className="text-base font-bold text-text">{adminEmail ?? '—'}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-sm font-semibold transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>

      {/* Inline 2FA Setup */}
      <Admin2FASetup
        inline
        twoFactorEnabled={twoFactorEnabled}
        twoFactorMethod={twoFactorMethod}
        onStartSetup={() => {}}
        onCancelSetup={() => {}}
      />
    </div>
  );
};

export default AdminSettingsPage;
