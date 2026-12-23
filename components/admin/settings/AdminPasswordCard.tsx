import React, { useState } from 'react';
import { Lock, CheckCircle2, XCircle, Eye, EyeOff, AlertCircle } from 'lucide-react';
import { API_BASE } from '../../../lib/constants';
import Button from '../../Button';

const AdminPasswordCard: React.FC = () => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const checks = [
    { label: 'At least 8 characters', ok: newPassword.length >= 8 },
    { label: 'One uppercase letter', ok: /[A-Z]/.test(newPassword) },
    { label: 'One lowercase letter', ok: /[a-z]/.test(newPassword) },
    { label: 'One number', ok: /\d/.test(newPassword) },
  ];
  const allChecksPass = checks.every((c) => c.ok);
  const matchesConfirm = confirmPassword.length > 0 && newPassword === confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!currentPassword) {
      setError('Please enter your current password.');
      return;
    }
    if (!allChecksPass) {
      setError('Please satisfy all password requirements.');
      return;
    }
    if (!matchesConfirm) {
      setError('New password and confirmation do not match.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/change-password`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const json = (await res.json().catch(() => null)) as {
        error?: string;
        message?: string;
      } | null;

      if (!res.ok) {
        setError(json?.error ?? 'Could not update password.');
        return;
      }

      setSuccess(json?.message ?? 'Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch {
      setError('Network error while updating password. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="bg-white border border-border rounded-2xl shadow-xs p-6 sm:p-8">
      <div className="flex items-start gap-3 mb-5">
        <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
          <Lock className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-text">Change Password</h2>
          <p className="text-xs sm:text-sm text-text-muted mt-0.5">
            Updating your password automatically signs out all other active sessions.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 max-w-md">
        <div>
          <label className="block text-xs font-semibold text-text mb-1.5" htmlFor="current-pw">
            Current Password
          </label>
          <div className="relative">
            <input
              id="current-pw"
              type={showCurrent ? 'text' : 'password'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-border bg-white text-sm text-text focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
            />
            <button
              type="button"
              onClick={() => setShowCurrent((v) => !v)}
              aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text"
            >
              {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-text mb-1.5" htmlFor="new-pw">
            New Password
          </label>
          <div className="relative">
            <input
              id="new-pw"
              type={showNew ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-border bg-white text-sm text-text focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
            />
            <button
              type="button"
              onClick={() => setShowNew((v) => !v)}
              aria-label={showNew ? 'Hide new password' : 'Show new password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text"
            >
              {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <ul className="grid grid-cols-2 gap-1.5 mt-2.5">
            {checks.map((c) => (
              <li
                key={c.label}
                className={`flex items-center gap-1.5 text-[11px] ${
                  c.ok ? 'text-emerald-700 font-medium' : 'text-text-muted'
                }`}
              >
                {c.ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <XCircle className="w-3.5 h-3.5 shrink-0 opacity-45" />
                )}
                <span>{c.label}</span>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <label className="block text-xs font-semibold text-text mb-1.5" htmlFor="confirm-pw">
            Confirm New Password
          </label>
          <input
            id="confirm-pw"
            type={showNew ? 'text' : 'password'}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
            className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-white text-sm text-text focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
          />
          {confirmPassword && !matchesConfirm && (
            <p className="text-[11px] text-rose-600 mt-1">Passwords do not match.</p>
          )}
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{success}</span>
          </div>
        )}

        <Button
          type="submit"
          size="sm"
          disabled={saving || !currentPassword || !allChecksPass || !matchesConfirm}
        >
          {saving ? 'Updating…' : 'Update Password'}
        </Button>
      </form>
    </section>
  );
};

export default AdminPasswordCard;
