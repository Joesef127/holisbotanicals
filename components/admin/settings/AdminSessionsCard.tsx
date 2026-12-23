import React, { useCallback, useEffect, useState } from 'react';
import { Monitor, ShieldCheck, LogOut, RefreshCw, AlertTriangle } from 'lucide-react';
import { API_BASE } from '../../../lib/constants';
import { formatDeviceSummary } from '../../../utils/deviceSummary';

interface SessionItem {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  isTrusted: boolean;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

const AdminSessionsCard: React.FC = () => {
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [currentDeviceTrusted, setCurrentDeviceTrusted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmRevokeOthers, setConfirmRevokeOthers] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/auth/sessions`, {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) throw new Error('Could not load active sessions.');
      const json = (await res.json()) as {
        sessions: SessionItem[];
        currentDeviceTrusted: boolean;
      };
      setSessions(json.sessions ?? []);
      setCurrentDeviceTrusted(Boolean(json.currentDeviceTrusted));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load sessions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const revokeOne = async (id: string) => {
    setBusyId(id);
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/auth/sessions/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Could not revoke session.');
      setFeedback('Session revoked.');
      await loadSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke session.');
    } finally {
      setBusyId(null);
    }
  };

  const revokeOthers = async () => {
    setBusyId('all-others');
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/auth/sessions/revoke-others`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Could not revoke other sessions.');
      setConfirmRevokeOthers(false);
      setFeedback('All other sessions have been signed out.');
      await loadSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke other sessions.');
    } finally {
      setBusyId(null);
    }
  };

  const untrustDevice = async () => {
    setBusyId('untrust');
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/auth/revoke-trusted-device`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Could not remove trusted-device status.');
      setCurrentDeviceTrusted(false);
      setFeedback('This browser will require a 2FA code on your next sign-in.');
      await loadSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to untrust device.');
    } finally {
      setBusyId(null);
    }
  };

  const otherSessionsCount = sessions.filter((s) => !s.isCurrent).length;

  return (
    <section className="bg-white border border-border rounded-2xl shadow-xs p-6 sm:p-8 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Monitor className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-text">Active Sessions &amp; Trusted Devices</h2>
            <p className="text-xs sm:text-sm text-text-muted mt-0.5">
              Review browsers currently signed into your admin account and revoke access if needed.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadSessions()}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-white text-xs font-medium text-text-muted hover:text-primary hover:border-primary/40 transition-colors self-start cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Trusted device banner */}
      {currentDeviceTrusted && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs">
          <div className="flex items-center gap-2 text-emerald-800">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>This browser is marked as a <strong>trusted device</strong> (skips 2FA for up to 7 days).</span>
          </div>
          <button
            type="button"
            disabled={busyId === 'untrust'}
            onClick={untrustDevice}
            className="text-xs font-semibold text-emerald-800 underline hover:text-emerald-950 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            {busyId === 'untrust' ? 'Removing…' : 'Untrust This Device'}
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
          {error}
        </div>
      )}
      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700">
          {feedback}
        </div>
      )}

      {/* Sessions list */}
      {loading && sessions.length === 0 ? (
        <div className="space-y-2.5">
          {[0, 1].map((i) => (
            <div key={i} className="h-16 rounded-xl bg-background animate-pulse" />
          ))}
        </div>
      ) : sessions.length === 0 ? (
        <p className="text-xs text-text-muted py-4 text-center">
          No tracked sessions found yet. Sign out and back in to start tracking this device.
        </p>
      ) : (
        <ul className="divide-y divide-border border border-border rounded-xl overflow-hidden">
          {sessions.map((s) => (
            <li
              key={s.id}
              className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-text">
                    {formatDeviceSummary(s.userAgent)}
                  </p>
                  {s.isCurrent && (
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                      This device
                    </span>
                  )}
                  {s.isTrusted && (
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                      2FA Trusted
                    </span>
                  )}
                </div>
                <p className="text-xs text-text-muted">
                  IP: {s.ipAddress ?? 'Unknown'} · Last active{' '}
                  {new Date(s.lastSeenAt).toLocaleString('en-NG', {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}{' '}
                  · Signed in{' '}
                  {new Date(s.createdAt).toLocaleDateString('en-NG', {
                    month: 'short',
                    day: 'numeric',
                  })}
                </p>
              </div>

              {!s.isCurrent && (
                <button
                  type="button"
                  disabled={busyId === s.id}
                  onClick={() => void revokeOne(s.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold transition-colors self-start sm:self-center cursor-pointer disabled:opacity-50"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  {busyId === s.id ? 'Revoking…' : 'Revoke'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* Revoke all other sessions */}
      <div className="pt-2 flex flex-col gap-3">
        {!confirmRevokeOthers ? (
          <button
            type="button"
            disabled={otherSessionsCount === 0}
            onClick={() => setConfirmRevokeOthers(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold transition-colors self-start cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <LogOut className="w-4 h-4" />
            Revoke All Other Sessions
            {otherSessionsCount > 0 ? ` (${otherSessionsCount})` : ''}
          </button>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs">
            <div className="flex items-start gap-2 text-amber-900">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                This will immediately sign out all other browsers and devices while keeping this session active.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmRevokeOthers(false)}
                className="px-3 py-1.5 rounded-lg border border-border bg-white text-text font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === 'all-others'}
                onClick={() => void revokeOthers()}
                className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 cursor-pointer disabled:opacity-50"
              >
                {busyId === 'all-others' ? 'Revoking…' : 'Confirm Revoke'}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

export default AdminSessionsCard;
