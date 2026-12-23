import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  LogOut,
  UserCheck,
  Shield,
  Store,
  Activity,
  ScrollText,
} from 'lucide-react';
import { useSeoMeta } from '../../hooks/useSeoMeta';
import { useAuth } from '../../context/AuthContext';
import { API_BASE } from '../../lib/constants';
import Admin2FASetup from '../../components/admin/Admin2FASetup';
import AdminPasswordCard from '../../components/admin/settings/AdminPasswordCard';
import AdminSessionsCard from '../../components/admin/settings/AdminSessionsCard';
import AdminStorefrontSettingsCard, {
  type AdminSiteSettings,
} from '../../components/admin/settings/AdminStorefrontSettingsCard';
import AdminIntegrationsCard from '../../components/admin/settings/AdminIntegrationsCard';
import AdminAuditRetentionCard from '../../components/admin/settings/AdminAuditRetentionCard';

type SettingsTab = 'security' | 'storefront' | 'integrations' | 'audit';

const TABS: { id: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'security', label: 'Security & Account', icon: Shield },
  { id: 'storefront', label: 'Storefront & Banner', icon: Store },
  { id: 'integrations', label: 'Integrations', icon: Activity },
  { id: 'audit', label: 'Audit & Data', icon: ScrollText },
];

function isValidTab(val: string | null): val is SettingsTab {
  return val === 'security' || val === 'storefront' || val === 'integrations' || val === 'audit';
}

const AdminSettingsPage: React.FC = () => {
  useSeoMeta({
    title: 'Admin Settings | Holis Botanicals',
    description: 'Restricted access.',
    url: '/admin/settings',
    noindex: true,
  });

  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = isValidTab(searchParams.get('tab'))
    ? (searchParams.get('tab') as SettingsTab)
    : 'security';

  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const { adminEmail, twoFactorEnabled, twoFactorMethod, logout } = useAuth();

  const [settings, setSettings] = useState<AdminSiteSettings | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setSettingsLoading(true);
    setSettingsError(null);
    try {
      const res = await fetch(`${API_BASE}/api/settings`, {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) throw new Error('Could not load site settings.');
      const json = (await res.json()) as AdminSiteSettings;
      setSettings(json);
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'Failed to load settings.');
    } finally {
      setSettingsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleTabChange = (tab: SettingsTab) => {
    setActiveTab(tab);
    const next = new URLSearchParams(searchParams);
    if (tab === 'security') next.delete('tab');
    else next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  const handleLogout = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-text">Settings &amp; Security</h1>
        <p className="text-sm text-text-muted mt-1">
          Manage your administrator security, active sessions, storefront settings, and integrations.
        </p>
      </div>

      {/* Tab bar */}
      <div
        role="tablist"
        aria-label="Admin settings sections"
        className="flex flex-wrap gap-2 border-b border-border pb-3"
      >
        {TABS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => handleTabChange(id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-colors cursor-pointer ${
                isActive
                  ? 'bg-primary text-white border-primary shadow-xs'
                  : 'bg-white text-text-muted border-border hover:border-primary/40 hover:text-primary'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Security & Account */}
      {activeTab === 'security' && (
        <div className="space-y-6">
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
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-sm font-semibold transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>

          <AdminPasswordCard />

          <Admin2FASetup
            inline
            twoFactorEnabled={twoFactorEnabled}
            twoFactorMethod={twoFactorMethod}
            onStartSetup={() => {}}
            onCancelSetup={() => {}}
          />

          <AdminSessionsCard />
        </div>
      )}

      {/* Storefront & Banner */}
      {activeTab === 'storefront' && (
        settingsLoading && !settings ? (
          <div className="space-y-4">
            <div className="h-64 rounded-2xl bg-white border border-border animate-pulse" />
            <div className="h-56 rounded-2xl bg-white border border-border animate-pulse" />
          </div>
        ) : settingsError && !settings ? (
          <div className="bg-white border border-rose-200 rounded-2xl p-8 text-center space-y-3">
            <p className="text-sm text-rose-700">{settingsError}</p>
            <button
              type="button"
              onClick={() => void loadSettings()}
              className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : settings ? (
          <AdminStorefrontSettingsCard settings={settings} onUpdated={setSettings} />
        ) : null
      )}

      {/* Integrations */}
      {activeTab === 'integrations' && <AdminIntegrationsCard />}

      {/* Audit & Data */}
      {activeTab === 'audit' && (
        settingsLoading && !settings ? (
          <div className="h-56 rounded-2xl bg-white border border-border animate-pulse" />
        ) : settingsError && !settings ? (
          <div className="bg-white border border-rose-200 rounded-2xl p-8 text-center space-y-3">
            <p className="text-sm text-rose-700">{settingsError}</p>
            <button
              type="button"
              onClick={() => void loadSettings()}
              className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : settings ? (
          <AdminAuditRetentionCard settings={settings} onUpdated={setSettings} />
        ) : null
      )}
    </div>
  );
};

export default AdminSettingsPage;
