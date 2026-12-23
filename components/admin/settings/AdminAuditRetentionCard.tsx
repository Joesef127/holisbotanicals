import React, { useState } from 'react';
import { ScrollText, Download, Shield, CheckCircle2, AlertCircle } from 'lucide-react';
import { API_BASE } from '../../../lib/constants';
import { AdminSiteSettings } from './AdminStorefrontSettingsCard';
import Button from '../../Button';

interface AdminAuditRetentionCardProps {
  settings: AdminSiteSettings;
  onUpdated: (next: AdminSiteSettings) => void;
}

const RETENTION_OPTIONS = [
  { value: 90, label: '90 Days' },
  { value: 180, label: '180 Days' },
  { value: 365, label: '1 Year (Recommended)' },
  { value: 730, label: '2 Years' },
  { value: 0, label: 'Keep Forever' },
];

const AdminAuditRetentionCard: React.FC<AdminAuditRetentionCardProps> = ({
  settings,
  onUpdated,
}) => {
  const [retention, setRetention] = useState<number>(settings.auditRetentionDays);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const savePolicy = async () => {
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`${API_BASE}/api/settings`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          whatsappNumber: settings.whatsappNumber,
          supportEmail: settings.supportEmail,
          salesNotificationEmail: settings.salesNotificationEmail,
          supportHours: settings.supportHours,
          deliveryEtaLagos: settings.deliveryEtaLagos,
          deliveryEtaOther: settings.deliveryEtaOther,
          announcementEnabled: settings.announcementEnabled,
          announcementText: settings.announcementText,
          announcementLink: settings.announcementLink,
          announcementLinkLabel: settings.announcementLinkLabel,
          announcementStartsAt: settings.announcementStartsAt,
          announcementEndsAt: settings.announcementEndsAt,
          auditRetentionDays: retention,
        }),
      });
      const json = (await res.json().catch(() => null)) as (AdminSiteSettings & { error?: string }) | null;
      if (!res.ok || !json || ('error' in json && json.error)) {
        setError(json?.error ?? 'Could not save retention policy.');
        return;
      }
      onUpdated(json);
      setSuccess('Audit log retention preference saved.');
    } catch {
      setError('Network error while saving retention preference.');
    } finally {
      setSaving(false);
    }
  };

  const handleBulkExport = async () => {
    setExporting(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/audit-logs/export`, {
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Could not export audit logs.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-border rounded-2xl shadow-xs p-6 sm:p-8 space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <ScrollText className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-text">Audit Log Retention Policy</h2>
            <p className="text-xs sm:text-sm text-text-muted mt-0.5">
              Choose your preferred retention window for operational and security audit events.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 flex items-start gap-2.5 text-xs text-blue-900">
          <Shield className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Audit logs are <strong>append-only</strong> and cannot be edited or deleted from the dashboard.
            Changing this setting records your preferred archival window for scheduled cleanup or compliance reviews.
          </span>
        </div>

        <div className="max-w-xs space-y-3">
          <label className="block text-xs font-semibold text-text" htmlFor="retention-select">
            Retention Window
          </label>
          <select
            id="retention-select"
            value={retention}
            onChange={(e) => setRetention(Number(e.target.value))}
            className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-white text-sm text-text focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
          >
            {RETENTION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <Button
            size="sm"
            onClick={() => void savePolicy()}
            disabled={saving || retention === settings.auditRetentionDays}
          >
            {saving ? 'Saving…' : 'Save Policy'}
          </Button>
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
      </section>

      <section className="bg-white border border-border rounded-2xl shadow-xs p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-text">Bulk Export Audit Logs</h2>
          <p className="text-xs sm:text-sm text-text-muted mt-0.5">
            Download up to 5,000 of your most recent audit events as a CSV file.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleBulkExport()}
          disabled={exporting}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-border bg-white text-sm font-semibold text-text hover:border-primary/40 hover:text-primary transition-colors shrink-0 cursor-pointer disabled:opacity-50"
        >
          <Download className="w-4 h-4" />
          {exporting ? 'Exporting…' : 'Export CSV'}
        </button>
      </section>
    </div>
  );
};

export default AdminAuditRetentionCard;
