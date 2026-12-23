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

                {isExpanded && (
                  <div className="px-4 sm:px-5 pb-4 pt-1 bg-background/60 border-t border-border/60 text-xs space-y-2">
                    <div className="grid sm:grid-cols-3 gap-2 text-text-muted">
                      <div>
                        <span className="font-semibold text-text">Entity:</span>{' '}
                        {entry.entityType ?? '—'} {entry.entityId ? `(${entry.entityId})` : ''}
                      </div>
                      <div>
                        <span className="font-semibold text-text">IP:</span> {entry.ipAddress ?? '—'}
                      </div>
                      <div className="truncate" title={entry.userAgent ?? undefined}>
                        <span className="font-semibold text-text">Agent:</span> {entry.userAgent ?? '—'}
                      </div>
                    </div>

                    {entry.metadata && (
                      <div>
                        <p className="font-semibold text-text mb-1">Details / Changes</p>
                        <pre className="bg-white border border-border rounded-xl p-3 overflow-x-auto text-[11px] leading-relaxed text-text">
                          {JSON.stringify(entry.metadata, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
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
