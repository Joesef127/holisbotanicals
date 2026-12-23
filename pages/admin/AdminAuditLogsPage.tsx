import React, { useCallback, useEffect, useState } from 'react';
import {
  RefreshCw,
  Search,
  Download,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  ScrollText,
  Info,
  AlertTriangle,
  ShieldAlert,
  ArrowRight,
  Monitor,
  Globe,
  Tag,
} from 'lucide-react';
import { useSeoMeta } from '../../hooks/useSeoMeta';
import { API_BASE } from '../../lib/constants';
import Button from '../../components/Button';
import Skeleton from '../../components/skeleton-loaders/Skeleton';

interface AuditLogEntry {
  id: number;
  action: string;
  category: string;
  severity: 'info' | 'warning' | 'critical';
  actorType: string;
  actorId: string | null;
  entityType: string | null;
  entityId: string | null;
  summary: string;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

interface AuditResponse {
  items: AuditLogEntry[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

const SEVERITY_BADGE: Record<string, { className: string; icon: React.ReactNode }> = {
  info: {
    className: 'bg-blue-50 text-blue-700 border-blue-200',
    icon: <Info className="w-3 h-3" />,
  },
  warning: {
    className: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: <AlertTriangle className="w-3 h-3" />,
  },
  critical: {
    className: 'bg-rose-50 text-rose-700 border-rose-200',
    icon: <ShieldAlert className="w-3 h-3" />,
  },
};

function computeFromIso(range: string): string | null {
  const now = new Date();
  if (range === '24h') {
    now.setHours(now.getHours() - 24);
    return now.toISOString();
  }
  if (range === '7d') {
    now.setDate(now.getDate() - 7);
    return now.toISOString();
  }
  if (range === '30d') {
    now.setDate(now.getDate() - 30);
    return now.toISOString();
  }
  return null;
}

function escapeCsvCell(val: unknown): string {
  const s = val == null ? '' : String(val);
  return `"${s.replace(/"/g, '""')}"`;
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function isChangePair(val: unknown): val is { from: unknown; to: unknown } {
  return isPlainObject(val) && 'from' in val && 'to' in val;
}

function formatDeviceSummary(ua: string | null): string {
  if (!ua || !ua.trim()) return 'Unknown device';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\//i.test(ua) || /Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';
  else if (/curl/i.test(ua)) return 'Command-line client (curl)';
  else if (/Postman/i.test(ua)) return 'Postman';
  else if (/node|undici|axios/i.test(ua)) return 'Server / API client';

  let os = '';
  if (/iPhone/i.test(ua)) os = 'iPhone';
  else if (/iPad/i.test(ua)) os = 'iPad';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return os ? `${browser} on ${os}` : browser;
}

const ENTITY_LABELS: Record<string, string> = {
  package: 'Package',
  packages: 'Package',
  testimonial: 'Review',
  testimonials: 'Review',
  blog: 'Blog Post',
  blog_post: 'Blog Post',
  order: 'Order',
  orders: 'Order',
  payment: 'Payment',
  admin: 'Admin Account',
  session: 'Admin Session',
  auth: 'Admin Account',
  distributor: 'Distributor Inquiry',
  subscriber: 'Subscriber',
  contact: 'Contact Message',
  upload: 'Media Upload',
};

function formatEntityLabel(entityType: string | null): string {
  if (!entityType) return 'General';
  const normalized = entityType.toLowerCase();
  return (
    ENTITY_LABELS[normalized] ??
    entityType
      .replace(/[_-]+/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase())
  );
}

const FIELD_LABELS: Record<string, string> = {
  price: 'Price',
  originalPrice: 'Original Price',
  containers: 'Containers',
  savingsText: 'Savings Note',
  deliveryText: 'Delivery Note',
  usageNote: 'Usage Note',
  totalAmount: 'Total Amount',
  subtotal: 'Subtotal',
  deliveryFee: 'Delivery Fee',
  expectedTotal: 'Submitted Total',
  serverTotal: 'Live Server Total',
  receivedAmount: 'Amount Received',
  expectedAmount: 'Expected Amount',
  receivedCurrency: 'Currency',
  paymentMethod: 'Payment Method',
  itemsOrdered: 'Items Ordered',
  productId: 'Product',
  gateway: 'Payment Gateway',
  reference: 'Reference',
  state: 'Delivery State',
  attempts: 'Attempts',
  method: 'Method',
  clearAll: 'Cleared All',
  ids: 'Affected Records',
  trustThisDevice: 'Trusted Device',
  trustedDevice: 'Trusted Device',
  twoFactorMethod: '2FA Method',
  twoFactorEnabled: '2FA Enabled',
  title: 'Title',
  category: 'Category',
  slug: 'Slug',
  name: 'Name',
  rating: 'Rating',
  badge: 'Badge',
  description: 'Description',
  subtitle: 'Subtitle',
  recommendedFor: 'Recommended For',
  businessType: 'Business Type',
  event: 'Event',
  origin: 'Origin',
  path: 'File Path',
  sizeBytes: 'File Size',
  contentType: 'File Type',
  location: 'Location',
  text: 'Review Text',
  sortOrder: 'Display Order',
  isFeatured: 'Featured',
  isPopular: 'Most Popular',
  status: 'Status',
  reason: 'Reason',
  email: 'Email',
  phone: 'Phone',
  count: 'Count',
};

const CURRENCY_KEYS = new Set([
  'price',
  'originalPrice',
  'totalAmount',
  'subtotal',
  'deliveryFee',
  'expectedTotal',
  'serverTotal',
  'receivedAmount',
  'expectedAmount',
]);

const PRODUCT_NAMES: Record<string, string> = {
  prostanone: 'Prostanone',
  menoset: 'Menoset',
};

function formatFieldLabel(key: string): string {
  if (FIELD_LABELS[key]) return FIELD_LABELS[key];
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatFieldValue(key: string, val: unknown): string {
  if (val === null || val === undefined || val === '') return 'None';
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (Array.isArray(val)) {
    if (val.length === 0) return 'None';
    if (key === 'ids' || val.length > 4) {
      return `${val.length} item${val.length === 1 ? '' : 's'}`;
    }
    return val.map((v) => String(v)).join(', ');
  }
  if (CURRENCY_KEYS.has(key)) {
    const num = typeof val === 'number' ? val : Number(val);
    if (Number.isFinite(num)) return `₦${num.toLocaleString('en-NG')}`;
  }
  if (key === 'sizeBytes') {
    const num = typeof val === 'number' ? val : Number(val);
    if (Number.isFinite(num)) return formatBytes(num);
  }
  if (key === 'productId' && typeof val === 'string') {
    return PRODUCT_NAMES[val.toLowerCase()] ?? val;
  }
  if (key === 'rating' && (typeof val === 'number' || typeof val === 'string')) {
    return `${val} / 5 stars`;
  }
  if (typeof val === 'object') {
    const entries = Object.entries(val as Record<string, unknown>).filter(
      ([, v]) => v !== null && v !== undefined && v !== '',
    );
    if (entries.length === 0) return 'None';
    return entries.map(([k, v]) => `${formatFieldLabel(k)}: ${formatFieldValue(k, v)}`).join(' · ');
  }
  return String(val);
}

const SKIPPED_DETAIL_KEYS = new Set(['changes', 'url']);

function parseAuditMetadata(metadata: unknown): {
  changeRows: Array<{ key: string; from: unknown; to: unknown }>;
  detailRows: Array<{ key: string; value: string }>;
} {
  if (!isPlainObject(metadata)) {
    return { changeRows: [], detailRows: [] };
  }

  const changeRows: Array<{ key: string; from: unknown; to: unknown }> = [];
  if (isPlainObject(metadata.changes)) {
    for (const [key, diff] of Object.entries(metadata.changes)) {
      if (isChangePair(diff)) {
        changeRows.push({ key, from: diff.from, to: diff.to });
      }
    }
  }

  const detailRows: Array<{ key: string; value: string }> = [];
  for (const [key, raw] of Object.entries(metadata)) {
    if (SKIPPED_DETAIL_KEYS.has(key)) continue;
    if (raw === null || raw === undefined || raw === '') continue;
    if (isPlainObject(raw) && Object.keys(raw).length === 0) continue;
    if (Array.isArray(raw) && raw.length === 0) continue;
    detailRows.push({ key, value: formatFieldValue(key, raw) });
  }

  return { changeRows, detailRows };
}

const AdminAuditLogsPage: React.FC = () => {
  useSeoMeta({
    title: 'Audit Logs | Admin',
    description: 'Restricted access.',
    url: '/admin/audit-logs',
    noindex: true,
  });

  const [data, setData] = useState<AuditResponse>({
    items: [],
    total: 0,
    page: 1,
    limit: 30,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [range, setRange] = useState('7d');
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({
      page: String(page),
      limit: '30',
    });
    if (category !== 'all') params.set('category', category);
    if (severity !== 'all') params.set('severity', severity);
    if (search.trim()) params.set('search', search.trim());
    const fromIso = computeFromIso(range);
    if (fromIso) params.set('from', fromIso);

    try {
      const res = await fetch(`${API_BASE}/api/audit-logs?${params.toString()}`, {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) throw new Error(`Failed to load audit logs (${res.status})`);
      const json = (await res.json()) as AuditResponse;
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load audit logs');
    } finally {
      setLoading(false);
    }
  }, [page, category, severity, search, range]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const exportCsv = () => {
    const headers = [
      'ID', 'Timestamp', 'Severity', 'Category', 'Action',
      'Actor Type', 'Actor', 'Entity Type', 'Entity ID', 'Summary', 'IP Address',
    ];
    const rows = data.items.map((item) =>
      [
        item.id,
        item.createdAt,
        item.severity,
        item.category,
        item.action,
        item.actorType,
        item.actorId ?? '',
        item.entityType ?? '',
        item.entityId ?? '',
        item.summary,
        item.ipAddress ?? '',
      ]
        .map(escapeCsvCell)
        .join(','),
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-text">Audit Logs</h1>
          <p className="text-sm text-text-muted mt-1">
            Append-only record of admin edits, logins, orders, payments, and security events.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={exportCsv}
            disabled={data.items.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-border bg-white text-sm font-medium text-text hover:border-primary/40 hover:text-primary transition-colors disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => void loadLogs()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-border bg-white text-sm font-medium text-text-muted hover:text-primary hover:border-primary/40 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <div className="relative lg:col-span-1">
          <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search summary, actor, action…"
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
          />
        </div>

        <select
          value={category}
          onChange={(e) => {
            setPage(1);
            setCategory(e.target.value);
          }}
          className="px-4 py-2.5 rounded-xl border border-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/25"
        >
          <option value="all">All Categories</option>
          <option value="auth">Auth &amp; Access</option>
          <option value="package">Packages</option>
          <option value="testimonial">Reviews</option>
          <option value="blog">Blog</option>
          <option value="order">Orders</option>
          <option value="payment">Payments</option>
          <option value="lead">Leads</option>
        </select>

        <select
          value={severity}
          onChange={(e) => {
            setPage(1);
            setSeverity(e.target.value);
          }}
          className="px-4 py-2.5 rounded-xl border border-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/25"
        >
          <option value="all">All Severities</option>
          <option value="info">Info</option>
          <option value="warning">Warning</option>
          <option value="critical">Critical</option>
        </select>

        <select
          value={range}
          onChange={(e) => {
            setPage(1);
            setRange(e.target.value);
          }}
          className="px-4 py-2.5 rounded-xl border border-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/25"
        >
          <option value="24h">Last 24 Hours</option>
          <option value="7d">Last 7 Days</option>
          <option value="30d">Last 30 Days</option>
          <option value="all">All Time</option>
        </select>
      </div>

      {loading && data.items.length === 0 ? (
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-xl" />
          ))}
        </div>
      ) : !loading && error ? (
        <div className="bg-white border border-red-200 rounded-2xl p-8 text-center">
          <p className="text-sm text-red-700 mb-4">{error}</p>
          <Button size="sm" onClick={() => void loadLogs()}>
            Retry
          </Button>
        </div>
      ) : data.items.length === 0 ? (
        <div className="bg-white border border-border rounded-2xl p-12 text-center">
          <ScrollText className="w-10 h-10 text-text-muted/40 mx-auto mb-3" />
          <p className="text-text font-semibold mb-1">No audit logs found</p>
          <p className="text-sm text-text-muted">Try widening your time range or clearing filters.</p>
        </div>
      ) : (
        <div className="bg-white border border-border rounded-2xl overflow-hidden shadow-xs divide-y divide-border">
          {data.items.map((entry) => {
            const sev = SEVERITY_BADGE[entry.severity] ?? SEVERITY_BADGE.info;
            const isExpanded = expandedId === entry.id;
            return (
              <div key={entry.id} className="transition-colors hover:bg-background/40">
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                  className="w-full text-left px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center gap-3"
                >
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${sev.className}`}
                    >
                      {sev.icon}
                      {entry.severity}
                    </span>
                    <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-background border border-border text-text-muted">
                      {entry.category}
                    </span>
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-text">{entry.summary}</p>
                    <p className="text-xs text-text-muted mt-0.5 truncate">
                      <span className="font-mono">{entry.action}</span>
                      {' · '}
                      <span>{entry.actorType}</span>
                      {entry.actorId ? ` (${entry.actorId})` : ''}
                      {entry.ipAddress ? ` · ${entry.ipAddress}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 text-xs text-text-muted">
                    <span className="whitespace-nowrap">
                      {new Date(entry.createdAt).toLocaleString('en-NG', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </div>
                </button>

                {isExpanded && (() => {
                  const { changeRows, detailRows } = parseAuditMetadata(entry.metadata);
                  const entityLabel = formatEntityLabel(entry.entityType);
                  const deviceLabel = formatDeviceSummary(entry.userAgent);

                  return (
                    <div className="px-4 sm:px-5 pb-4 pt-3 bg-background/60 border-t border-border/60 text-xs space-y-4">
                      {/* Context strip */}
                      <div className="grid sm:grid-cols-3 gap-3 bg-white border border-border rounded-xl p-3">
                        <div className="flex items-start gap-2 min-w-0">
                          <Tag className="w-3.5 h-3.5 text-text-muted shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <p className="text-[10px] uppercase tracking-wider font-semibold text-text-muted">
                              Resource
                            </p>
                            <p className="text-text font-medium truncate">
                              {entityLabel}
                              {entry.entityId ? ` · ${entry.entityId}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-start gap-2 min-w-0">
                          <Globe className="w-3.5 h-3.5 text-text-muted shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <p className="text-[10px] uppercase tracking-wider font-semibold text-text-muted">
                              IP Address
                            </p>
                            <p className="text-text font-medium truncate">
                              {entry.ipAddress ?? 'Not recorded'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-start gap-2 min-w-0">
                          <Monitor className="w-3.5 h-3.5 text-text-muted shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <p className="text-[10px] uppercase tracking-wider font-semibold text-text-muted">
                              Device
                            </p>
                            <p
                              className="text-text font-medium truncate"
                              title={entry.userAgent ?? undefined}
                            >
                              {deviceLabel}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* What Changed */}
                      {changeRows.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-[11px] uppercase tracking-wider font-semibold text-text-muted">
                            What Changed
                          </p>
                          <div className="bg-white border border-border rounded-xl divide-y divide-border overflow-hidden">
                            {changeRows.map((change) => (
                              <div
                                key={change.key}
                                className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3"
                              >
                                <span className="font-semibold text-text sm:w-40 shrink-0">
                                  {formatFieldLabel(change.key)}
                                </span>
                                <div className="flex flex-wrap items-center gap-2 min-w-0">
                                  <span className="text-text-muted line-through break-words">
                                    {formatFieldValue(change.key, change.from)}
                                  </span>
                                  <ArrowRight className="w-3.5 h-3.5 text-text-muted shrink-0" />
                                  <span className="font-semibold text-primary break-words">
                                    {formatFieldValue(change.key, change.to)}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Event Details */}
                      {detailRows.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-[11px] uppercase tracking-wider font-semibold text-text-muted">
                            Event Details
                          </p>
                          <dl className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                            {detailRows.map((detail) => (
                              <div
                                key={detail.key}
                                className="bg-white border border-border rounded-xl px-3.5 py-2.5 min-w-0"
                              >
                                <dt className="text-[10px] uppercase tracking-wider font-semibold text-text-muted">
                                  {formatFieldLabel(detail.key)}
                                </dt>
                                <dd className="text-xs font-medium text-text mt-0.5 break-words">
                                  {detail.value}
                                </dd>
                              </div>
                            ))}
                          </dl>
                        </div>
                      )}

                      {changeRows.length === 0 && detailRows.length === 0 && (
                        <p className="text-text-muted italic">
                          No additional details were recorded for this event.
                        </p>
                      )}
                    </div>
                  );
                })()}
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {data.total > 0 && (
        <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-text-muted">
          <span>
            Showing page <strong className="text-text">{data.page}</strong> of{' '}
            <strong className="text-text">{data.totalPages}</strong> ({data.total.toLocaleString()} total events)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border bg-white hover:border-primary/40 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" /> Prev
            </button>
            <button
              type="button"
              disabled={page >= data.totalPages}
              onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border bg-white hover:border-primary/40 disabled:opacity-40"
            >
              Next <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminAuditLogsPage;
