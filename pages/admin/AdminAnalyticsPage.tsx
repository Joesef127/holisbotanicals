import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ShieldAlert, AlertTriangle, Info, Clock, ScrollText } from 'lucide-react';
import { useSeoMeta } from '../../hooks/useSeoMeta';
import { useAdminDashboard } from '../../hooks/useAdminDashboard';
import AdminStatCards from '../../components/admin/AdminStatCards';
import AnalyticsTrendChart from '../../components/admin/AnalyticsTrendChart';
import AnalyticsInsightsRow from '../../components/admin/AnalyticsInsightsRow';
import AdminTabs from '../../components/admin/AdminTabs';
import AdminControlsBar from '../../components/admin/AdminControlsBar';
import AdminConfirmBanner from '../../components/admin/AdminConfirmBanner';
import AdminDataView from '../../components/admin/AdminDataView';
import AdminPagination from '../../components/admin/AdminPagination';
import AdminSkeleton from '../../components/skeleton-loaders/admin/AdminSkeleton';
import {
  AnalyticsRange,
  AnalyticsResponse,
  Stats,
} from '../../components/admin/adminTypes';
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

const COMPARISON_LABELS: Record<AnalyticsRange, string | undefined> = {
  '7d': 'vs prev 7d',
  '30d': 'vs prev 30d',
  '90d': 'vs prev 90d',
  '12m': 'vs prev 12m',
  all: undefined,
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
  const [analyticsRange, setAnalyticsRange] = useState<AnalyticsRange>('30d');
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);

  const fetchAnalytics = useCallback(async (range: AnalyticsRange) => {
    setAnalyticsLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/analytics?range=${range}`, {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) return;
      const json = (await res.json()) as AnalyticsResponse;
      setAnalytics(json);
    } catch {
      /* keep previous analytics on transient error */
    } finally {
      setAnalyticsLoading(false);
    }
  }, []);

  const fetchRecentLogs = useCallback(() => {
    fetch(`${API_BASE}/api/audit-logs?limit=6`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { items?: RecentAuditItem[] } | null) => {
        if (d?.items) setRecentLogs(d.items);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    void fetchAnalytics(analyticsRange);
  }, [analyticsRange, fetchAnalytics]);

  useEffect(() => {
    fetchRecentLogs();
  }, [fetchRecentLogs]);

  if (!dash.stats && dash.loading) return <AdminSkeleton />;

  const kpiStats: Stats | null = analytics
    ? {
        orders: analytics.summary.totalOrders,
        paidOrders: analytics.summary.confirmedOrders,
        codOrders: analytics.summary.codOrders,
        onlinePaidOrders: analytics.summary.onlinePaidOrders,
        revenue: analytics.summary.revenue,
        distributors: dash.stats?.distributors ?? 0,
        subscribers: dash.stats?.subscribers ?? 0,
        contacts: dash.stats?.contacts ?? 0,
      }
    : dash.stats;

  const handleRefreshAll = () => {
    dash.fetchTab(dash.activeTab);
    dash.fetchStats();
    void fetchAnalytics(analyticsRange);
    fetchRecentLogs();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-text">Analytics &amp; Overview</h1>
          <p className="text-sm text-text-muted mt-1">
            Monitor revenue trends, conversion rates, top delivery states, and recent activity.
          </p>
        </div>
      </div>

      {kpiStats && (
        <AdminStatCards
          stats={kpiStats}
          deltas={analytics?.deltas ?? null}
          comparisonLabel={COMPARISON_LABELS[analyticsRange]}
        />
      )}

      {/* 2-Column Main Row: Trend Chart + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        <div className="lg:col-span-2">
          <AnalyticsTrendChart
            series={analytics?.series ?? []}
            range={analyticsRange}
            onRangeChange={setAnalyticsRange}
            loading={analyticsLoading}
          />
        </div>

        <section className="lg:col-span-1 bg-white border border-border rounded-2xl p-5 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold uppercase tracking-wider text-text-muted">
              Recent Activity
            </h2>
            <Link
              to="/admin/audit-logs"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              View all <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {recentLogs.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
              <ScrollText className="w-8 h-8 text-text-muted/35 mb-2" />
              <p className="text-xs font-medium text-text-muted">No recent events recorded yet.</p>
            </div>
          ) : (
            <ul className="divide-y divide-border/70 flex-1">
              {recentLogs.map((log) => (
                <li key={log.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex items-start gap-2 min-w-0">
                    <span className="mt-0.5">{SEVERITY_ICON[log.severity] ?? SEVERITY_ICON.info}</span>
                    <p className="text-xs font-medium text-text leading-snug line-clamp-2">
                      {log.summary}
                    </p>
                  </div>
                  <div className="pl-5 flex items-center justify-between gap-2 text-[11px] text-text-muted">
                    <span className="truncate">{log.actorId ?? log.category}</span>
                    <span className="whitespace-nowrap flex items-center gap-1 shrink-0">
                      <Clock className="w-3 h-3" />
                      {new Date(log.createdAt).toLocaleString('en-NG', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Product & Payment Mix, Top Delivery States, Online Conversion */}
      <AnalyticsInsightsRow analytics={analytics} loading={analyticsLoading} />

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
        onRefresh={handleRefreshAll}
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
          onConfirm={async () => {
            if (dash.confirmClear === 'all') await dash.doDelete();
            else await dash.doDelete(Array.from(dash.selected) as number[]);
            void fetchAnalytics(analyticsRange);
            fetchRecentLogs();
          }}
        />
      )}

      <AdminDataView
        loading={dash.loading}
        rows={dash.rows}
        filteredRows={dash.paginatedRows}
        viewMode={dash.viewMode}
        selected={dash.selected}
        allSelected={dash.allSelected}
        startIndex={dash.startIndex}
        onToggleSelect={dash.toggleSelect}
        onToggleSelectAll={dash.toggleSelectAll}
      />

      {!dash.loading && (
        <AdminPagination
          page={dash.page}
          totalPages={dash.totalPages}
          totalItems={dash.filteredRows.length}
          totalUnfiltered={dash.rows.length}
          pageSize={dash.pageSize}
          selectedCount={dash.selected.size}
          itemLabel="records"
          onPageChange={dash.setPage}
          onPageSizeChange={dash.setPageSize}
        />
      )}
    </div>
  );
};

export default AdminAnalyticsPage;
