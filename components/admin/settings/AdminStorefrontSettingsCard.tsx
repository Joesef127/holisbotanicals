import React, { useEffect, useState } from 'react';
import { Store, Megaphone, ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react';
import { API_BASE } from '../../../lib/constants';
import { broadcastContentChange } from '../../../utils/contentSync';
import Button from '../../Button';

export interface AdminSiteSettings {
  id: number;
  whatsappNumber: string;
  supportEmail: string;
  salesNotificationEmail: string;
  supportHours: string;
  deliveryEtaLagos: string;
  deliveryEtaOther: string;
  announcementEnabled: boolean;
  announcementText: string;
  announcementLink: string;
  announcementLinkLabel: string;
  announcementStartsAt: string | null;
  announcementEndsAt: string | null;
  auditRetentionDays: number;
  updatedAt: string;
}

interface AdminStorefrontSettingsCardProps {
  settings: AdminSiteSettings;
  onUpdated: (next: AdminSiteSettings) => void;
}

function toDateTimeLocal(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDateTimeLocal(val: string): string | null {
  if (!val.trim()) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

const AdminStorefrontSettingsCard: React.FC<AdminStorefrontSettingsCardProps> = ({
  settings,
  onUpdated,
}) => {
  const [form, setForm] = useState({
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
    announcementStartsAt: toDateTimeLocal(settings.announcementStartsAt),
    announcementEndsAt: toDateTimeLocal(settings.announcementEndsAt),
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    setForm({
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
      announcementStartsAt: toDateTimeLocal(settings.announcementStartsAt),
      announcementEndsAt: toDateTimeLocal(settings.announcementEndsAt),
    });
  }, [settings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch(`${API_BASE}/api/settings`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          announcementStartsAt: fromDateTimeLocal(form.announcementStartsAt),
          announcementEndsAt: fromDateTimeLocal(form.announcementEndsAt),
          auditRetentionDays: settings.auditRetentionDays,
        }),
      });
      const json = (await res.json().catch(() => null)) as (AdminSiteSettings & { error?: string }) | null;
      if (!res.ok || !json || 'error' in json && json.error) {
        setError(json?.error ?? 'Failed to save storefront settings.');
        return;
      }

      onUpdated(json);
      broadcastContentChange({ resource: 'settings' });
      setSuccess('Storefront settings saved and synced to the live website.');
    } catch {
      setError('Network error while saving settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Contact & Delivery */}
      <section className="bg-white border border-border rounded-2xl shadow-xs p-6 sm:p-8 space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Store className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-text">Contact &amp; Delivery Settings</h2>
            <p className="text-xs sm:text-sm text-text-muted mt-0.5">
              Changes sync automatically to the WhatsApp button, footer, and order notification emails.
            </p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-text mb-1.5" htmlFor="wa-num">
              WhatsApp Support Number
            </label>
            <input
              id="wa-num"
              type="text"
              value={form.whatsappNumber}
              onChange={(e) => setForm((f) => ({ ...f, whatsappNumber: e.target.value }))}
              placeholder="2348155931140"
              className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-white text-sm text-text focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
            />
            <p className="text-[11px] text-text-muted mt-1">Country code + digits only (e.g. 2348155931140)</p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-text mb-1.5" htmlFor="support-hours">
              Support Hours
            </label>
            <input
              id="support-hours"
              type="text"
              value={form.supportHours}
              onChange={(e) => setForm((f) => ({ ...f, supportHours: e.target.value }))}
              placeholder="Mon-Sat, 9AM-6PM WAT"
              className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-white text-sm text-text focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-text mb-1.5" htmlFor="support-email">
              Public Support Email
            </label>
            <input
              id="support-email"
              type="email"
              value={form.supportEmail}
              onChange={(e) => setForm((f) => ({ ...f, supportEmail: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-white text-sm text-text focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-text mb-1.5" htmlFor="sales-email">
              Sales / Order Alert Email (Internal)
            </label>
            <input
              id="sales-email"
              type="email"
              value={form.salesNotificationEmail}
              onChange={(e) => setForm((f) => ({ ...f, salesNotificationEmail: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-white text-sm text-text focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-text mb-1.5" htmlFor="eta-lagos">
              Lagos Delivery ETA
            </label>
            <input
              id="eta-lagos"
              type="text"
              value={form.deliveryEtaLagos}
              onChange={(e) => setForm((f) => ({ ...f, deliveryEtaLagos: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-white text-sm text-text focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-text mb-1.5" htmlFor="eta-other">
              Outside-Lagos Delivery ETA
            </label>
            <input
              id="eta-other"
              type="text"
              value={form.deliveryEtaOther}
              onChange={(e) => setForm((f) => ({ ...f, deliveryEtaOther: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-white text-sm text-text focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
            />
          </div>
        </div>
      </section>

      {/* Announcement Banner */}
      <section className="bg-white border border-border rounded-2xl shadow-xs p-6 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-text">Announcement Banner</h2>
              <p className="text-xs sm:text-sm text-text-muted mt-0.5">
                Show an optional site-wide promo or notice bar above the navigation bar.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 cursor-pointer select-none shrink-0">
            <input
              type="checkbox"
              checked={form.announcementEnabled}
              onChange={(e) => setForm((f) => ({ ...f, announcementEnabled: e.target.checked }))}
              className="sr-only peer"
            />
            <span className="w-11 h-6 bg-gray-200 rounded-full relative transition-colors peer-checked:bg-primary after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-5 after:h-5 after:bg-white after:rounded-full after:transition-transform peer-checked:after:translate-x-5" />
            <span className="text-xs font-semibold text-text">
              {form.announcementEnabled ? 'Enabled' : 'Disabled'}
            </span>
          </label>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-text mb-1.5" htmlFor="banner-text">
              Banner Message
            </label>
            <input
              id="banner-text"
              type="text"
              maxLength={280}
              value={form.announcementText}
              onChange={(e) => setForm((f) => ({ ...f, announcementText: e.target.value }))}
              placeholder="Free Lagos delivery on all 3-pack orders this week!"
              className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-white text-sm text-text focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
            />
            <p className="text-[11px] text-text-muted mt-1 text-right">
              {form.announcementText.length} / 280
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-text mb-1.5" htmlFor="banner-link">
                Optional Link URL
              </label>
              <input
                id="banner-link"
                type="text"
                value={form.announcementLink}
                onChange={(e) => setForm((f) => ({ ...f, announcementLink: e.target.value }))}
                placeholder="/prostanone or https://..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-white text-sm text-text focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-text mb-1.5" htmlFor="banner-label">
                Link Label
              </label>
              <input
                id="banner-label"
                type="text"
                maxLength={60}
                value={form.announcementLinkLabel}
                onChange={(e) => setForm((f) => ({ ...f, announcementLinkLabel: e.target.value }))}
                placeholder="Learn more"
                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-white text-sm text-text focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-text mb-1.5" htmlFor="banner-start">
                Starts At (Optional)
              </label>
              <input
                id="banner-start"
                type="datetime-local"
                value={form.announcementStartsAt}
                onChange={(e) => setForm((f) => ({ ...f, announcementStartsAt: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-white text-sm text-text focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-text mb-1.5" htmlFor="banner-end">
                Ends At (Optional)
              </label>
              <input
                id="banner-end"
                type="datetime-local"
                value={form.announcementEndsAt}
                onChange={(e) => setForm((f) => ({ ...f, announcementEndsAt: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-white text-sm text-text focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              />
            </div>
          </div>

          {/* Live Preview */}
          {form.announcementText.trim() && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                Live Preview
              </p>
              <div className="rounded-xl overflow-hidden border border-border">
                <div className="bg-secondary text-white text-xs sm:text-sm py-2.5 px-4 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-center">
                  <span className="font-medium">{form.announcementText}</span>
                  {form.announcementLink.trim() && (
                    <span className="inline-flex items-center gap-1 font-semibold text-accent whitespace-nowrap">
                      {form.announcementLinkLabel.trim() || 'Learn more'}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-700">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{success}</span>
        </div>
      )}

      <div className="flex justify-end">
        <Button type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save Storefront Settings'}
        </Button>
      </div>
    </form>
  );
};

export default AdminStorefrontSettingsCard;
