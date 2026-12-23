import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Mail,
  Send,
} from 'lucide-react';
import { API_BASE } from '../../../lib/constants';
import { useAuth } from '../../../context/AuthContext';
import Button from '../../Button';

interface IntegrationEntry {
  key: string;
  name: string;
  category: string;
  status: 'connected' | 'configured' | 'missing' | 'error';
  latencyMs?: number | null;
  detail: string;
}

const STATUS_META = {
  connected: {
    label: 'Connected',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: <CheckCircle2 className="w-3.5 h-3.5" />,
  },
  configured: {
    label: 'Configured',
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    icon: <CheckCircle2 className="w-3.5 h-3.5" />,
  },
  missing: {
    label: 'Not Configured',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: <AlertTriangle className="w-3.5 h-3.5" />,
  },
  error: {
    label: 'Error',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    icon: <XCircle className="w-3.5 h-3.5" />,
  },
};

const AdminIntegrationsCard: React.FC = () => {
  const { adminEmail } = useAuth();
  const [items, setItems] = useState<IntegrationEntry[]>([]);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [testEmail, setTestEmail] = useState(adminEmail ?? '');
  const [sendingTest, setSendingTest] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/settings/integrations`, {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) throw new Error('Could not check integration status.');
      const json = (await res.json()) as {
        checkedAt: string;
        integrations: IntegrationEntry[];
      };
      setItems(json.integrations ?? []);
      setCheckedAt(json.checkedAt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load integrations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingTest(true);
    setTestResult(null);
    try {
      const res = await fetch(`${API_BASE}/api/settings/test-email`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: testEmail.trim() || undefined }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        sentTo?: string;
        error?: string;
      } | null;
      if (!res.ok || !json?.ok) {
        setTestResult({
          ok: false,
          message: json?.error ?? 'Failed to send test email.',
        });
      } else {
        setTestResult({
          ok: true,
          message: `Test email sent to ${json.sentTo ?? testEmail}.`,
        });
      }
    } catch {
      setTestResult({ ok: false, message: 'Network error while sending test email.' });
    } finally {
      setSendingTest(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-border rounded-2xl shadow-xs p-6 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-text">Integration Health</h2>
              <p className="text-xs sm:text-sm text-text-muted mt-0.5">
                Read-only status of connected services. Secret values are never exposed.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadHealth()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-white text-xs font-medium text-text-muted hover:text-primary hover:border-primary/40 transition-colors self-start cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Re-check
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
            {error}
          </div>
        )}

        {loading && items.length === 0 ? (
          <div className="grid sm:grid-cols-2 gap-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-20 rounded-xl bg-background animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            {items.map((item) => {
              const meta = STATUS_META[item.status] ?? STATUS_META.missing;
              return (
                <div
                  key={item.key}
                  className="rounded-xl border border-border bg-background/40 p-4 flex flex-col gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-text">{item.name}</p>
                      <p className="text-[11px] text-text-muted">{item.category}</p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border shrink-0 ${meta.badge}`}
                    >
                      {meta.icon}
                      {meta.label}
                    </span>
                  </div>
                  <p className="text-xs text-text-muted">
                    {item.detail}
                    {typeof item.latencyMs === 'number' ? ` · ${item.latencyMs}ms` : ''}
                  </p>
                </div>
              );
            })}
          </div>
        )}

        {checkedAt && (
          <p className="text-[11px] text-text-muted text-right">
            Last checked{' '}
            {new Date(checkedAt).toLocaleString('en-NG', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })}
          </p>
        )}
      </section>

      {/* Send Test Email */}
      <section className="bg-white border border-border rounded-2xl shadow-xs p-6 sm:p-8 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Mail className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-text">Send Test Email</h2>
            <p className="text-xs sm:text-sm text-text-muted mt-0.5">
              Verify your Resend API key and sender domain by sending a quick test message.
            </p>
          </div>
        </div>

        <form onSubmit={handleSendTest} className="flex flex-col sm:flex-row gap-3 max-w-lg">
          <input
            type="email"
            value={testEmail}
            onChange={(e) => setTestEmail(e.target.value)}
            placeholder="admin@holisbotanicals.com"
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-border bg-white text-sm text-text focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
          />
          <Button type="submit" size="sm" disabled={sendingTest} className="shrink-0">
            <Send className="w-4 h-4 mr-1.5" />
            {sendingTest ? 'Sending…' : 'Send Test'}
          </Button>
        </form>

        {testResult && (
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs ${
              testResult.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-rose-200 bg-rose-50 text-rose-700'
            }`}
          >
            {testResult.message}
          </div>
        )}
      </section>
    </div>
  );
};

export default AdminIntegrationsCard;
