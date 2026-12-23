import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ShieldAlert, AlertTriangle, Info, Clock } from 'lucide-react';
import { useSeoMeta } from '../../hooks/useSeoMeta';
import { useAdminDashboard } from '../../hooks/useAdminDashboard';
import AdminStatCards from '../../components/admin/AdminStatCards';
import AdminTabs from '../../components/admin/AdminTabs';
import AdminControlsBar from '../../components/admin/AdminControlsBar';
import AdminConfirmBanner from '../../components/admin/AdminConfirmBanner';
import AdminDataView from '../../components/admin/AdminDataView';
import AdminSkeleton from '../../components/skeleton-loaders/admin/AdminSkeleton';
import { API_BASE } from '../../lib/constants';

interface RecentAuditItem {
  id: number;
  action: string;
  category: string;
  severity: 'info' | 'warning' | 'critical';
  actorId: string | null;
  summary: string;
  createdAt: string;
}

const SEVERITY_ICON = {
  info: <Info className="w-3.5 h-3.5 text-blue-600 shrink-0" />,
  warning: <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />,
  critical: <ShieldAlert className="w-3.5 h-3.5 text-rose-600 shrink-0" />,
};

const AdminAnalyticsPage: React.FC = () => {
  useSeoMeta({
    title: 'Admin Analytics | Holis Botanicals',
    description: 'Restricted access.',
    url: '/admin',
    noindex: true,
  });

  const dash = useAdminDashboard();
  const [recentLogs, setRecentLogs] = useState<RecentAuditItem[]>([]);

  useEffect(() => {
    fetch(`${API_BASE}/api/audit-logs?limit=5`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { items?: RecentAuditItem[] } | null) => {
        if (d?.items) setRecentLogs(d.items);
      })
      .catch(() => {});
  }, []);

  if (!dash.stats && dash.loading) return <AdminSkeleton />;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-text">Analytics &amp; Overview</h1>
          <p className="text-sm text-text-muted mt-1">
            Monitor store orders, revenue, leads, and recent activity.
          </p>
        </div>
      </div>

      {dash.stats && <AdminStatCards stats={dash.stats} />}

      {/* Recent Activity Preview */}
      {recentLogs.length > 0 && (
        <section className="mb-8 bg-white border border-border rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold uppercase tracking-wider text-text-muted">
              Recent Activity
            </h2>
            <Link
              to="/admin/audit-logs"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              View all logs <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <ul className="divide-y divide-border/70">
            {recentLogs.map((log) => (
              <li key={log.id} className="py-2.5 flex items-start justify-between gap-4 text-xs sm:text-sm">
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="mt-1">{SEVERITY_ICON[log.severity] ?? SEVERITY_ICON.info}</span>
                  <div className="min-w-0">
                    <p className="text-text font-medium truncate sm:whitespace-normal">{log.summary}</p>
                    <p className="text-[11px] text-text-muted">
                      {log.actorId ? `${log.actorId} · ` : ''}
                      {log.action}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] text-text-muted whitespace-nowrap flex items-center gap-1 shrink-0">
                  <Clock className="w-3 h-3" />
                  {new Date(log.createdAt).toLocaleString('en-NG', {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <AdminTabs
        activeTab={dash.activeTab}
        onTabChange={dash.setActiveTab}
        getBadge={dash.getBadge}
      />

      <AdminControlsBar
        search={dash.search}
        onSearchChange={dash.setSearch}
        timeRange={dash.timeRange}
        onTimeRangeChange={dash.setTimeRange}
        viewMode={dash.viewMode}
        onViewModeChange={dash.setViewMode}
        onRefresh={() => {
          dash.fetchTab(dash.activeTab);
          dash.fetchStats();
        }}
        selectedSize={dash.selected.size}
        onDeleteSelected={() => dash.setConfirmClear('selected')}
        onClearAll={() => dash.setConfirmClear('all')}
      />

      {dash.confirmClear && (
        <AdminConfirmBanner
          confirmClear={dash.confirmClear}
          rowCount={dash.rows.length}
          selectedSize={dash.selected.size}
          deleting={dash.deleting}
          onCancel={() => dash.setConfirmClear(null)}
          onConfirm={() =>
            dash.confirmClear === 'all'
              ? dash.doDelete()
              : dash.doDelete(Array.from(dash.selected) as number[])
          }
        />
      )}

      <AdminDataView
        loading={dash.loading}
        rows={dash.rows}
        filteredRows={dash.filteredRows}
        viewMode={dash.viewMode}
        selected={dash.selected}
        allSelected={dash.allSelected}
        onToggleSelect={dash.toggleSelect}
        onToggleSelectAll={dash.toggleSelectAll}
      />

      {dash.filteredRows.length > 0 && (
        <p className="mt-4 text-xs text-text-muted text-right">
          Showing {dash.filteredRows.length} of {dash.rows.length} records
          {dash.selected.size > 0 && ` · ${dash.selected.size} selected`}
        </p>
      )}
    </div>
  );
};

export default AdminAnalyticsPage;
