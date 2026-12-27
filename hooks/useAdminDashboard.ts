import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useModal } from '../context/ModalContext';
import {
  Tab,
  TimeRange,
  ViewMode,
  Stats,
  DEFAULT_PAGE_SIZE,
  getTimeCutoff,
} from '../components/admin/adminTypes';
import { API_BASE } from '../lib/constants';

export function useAdminDashboard() {
  const { adminEmail, logout } = useAuth();
  const { showAlert } = useModal();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<Tab>('orders');
  const [data, setData] = useState<Record<Tab, Record<string, unknown>[]>>({
    orders: [], distributors: [], subscribers: [], contacts: [],
  });
  const [fetched, setFetched] = useState<Set<Tab>>(new Set());
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);

  const [timeRange, setTimeRange] = useState<TimeRange>('all');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>(() => 
    typeof window !== 'undefined' && window.innerWidth < 640 ? 'cards' : 'table'
  );
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [confirmClear, setConfirmClear] = useState<'all' | 'selected' | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  const fetchStats = useCallback(() => {
    fetch(`${API_BASE}/api/stats`, {
      credentials: 'include',
    })
      .then((r) => r.json())
      .then((s: Stats) => setStats(s))
      .catch(() => {});
  }, []);

  const fetchTab = useCallback((tab: Tab) => {
    setLoading(true);
    const PAGE_SIZE = 200;
    (async () => {
      const all: Record<string, unknown>[] = [];
      for (let page = 1; page <= 50; page++) {
        const r = await fetch(`${API_BASE}/api/${tab}?page=${page}&limit=${PAGE_SIZE}`, {
          credentials: 'include',
        });
        if (!r.ok) throw new Error(`${r.status}`);
        const rows = (await r.json()) as Record<string, unknown>[];
        all.push(...rows);
        if (rows.length < PAGE_SIZE) break;
      }
      setData((prev) => ({ ...prev, [tab]: all }));
      setFetched((prev) => new Set(prev).add(tab));
    })()
      .catch((err) => console.error('Failed to load', tab, err))
      .finally(() => setLoading(false));
  }, []);

  // Stats on mount
  useEffect(() => { fetchStats(); }, [fetchStats]);

  // Fetch active tab on tab change, reset selection
  useEffect(() => {
    fetchTab(activeTab);
    setSelected(new Set());
  }, [activeTab, fetchTab]);

  // Reset pagination when tab, filters, or page size change
  useEffect(() => {
    setPage(1);
  }, [activeTab, search, timeRange, pageSize]);

  // Adjust view mode on window resize
  useEffect(() => {
    const handleResize = () => {
      const isMobile = window.innerWidth < 768;
      setViewMode(isMobile ? 'cards' : 'table');
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  const rows = data[activeTab];

  const filteredRows = (() => {
    let result = rows;
    const cutoff = getTimeCutoff(timeRange);
    if (cutoff) {
      result = result.filter((row) => {
        const raw = row.created_at ?? row.createdAt;
        if (!raw) return true;
        return new Date(String(raw)) >= cutoff;
      });
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter((row) =>
        Object.entries(row)
          .filter(([key]) => key !== 'id')
          .some(([, v]) => v != null && String(v).toLowerCase().includes(q)),
      );
    }
    return result;
  })();

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedRows = filteredRows.slice(startIndex, startIndex + pageSize);

  const pageIds = paginatedRows.map((r) => r.id as number).filter((id) => id != null);
  const allSelected = pageIds.length > 0 && pageIds.every((id) => selected.has(id));

  const toggleSelect = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const toggleSelectAll = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
      }
      return next;
    });

  const doDelete = async (ids?: number[]) => {
    setDeleting(true);
    try {
      const res = await fetch(`${API_BASE}/api/${activeTab}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ids ? { ids } : { clearAll: true }),
      });
      if (!res.ok) {
        await showAlert({ title: 'Delete Failed', message: 'Delete failed. Please try again.' });
      }
    } catch {
      await showAlert({
        title: 'Connection Error',
        message: 'Delete failed. Please check your connection and try again.',
      });
    }
    setSelected(new Set());
    setConfirmClear(null);
    await Promise.all([fetchTab(activeTab), fetchStats()]);
    setDeleting(false);
  };

  const tabStatKey: Record<Tab, keyof Stats> = {
    orders: 'orders',
    distributors: 'distributors',
    subscribers: 'subscribers',
    contacts: 'contacts',
  };

  const getBadge = (tab: Tab): number => {
    if (fetched.has(tab)) return data[tab].length;
    return stats ? stats[tabStatKey[tab]] : 0;
  };

  return {
    adminEmail,
    activeTab,
    setActiveTab,
    loading,
    stats,
    timeRange,
    setTimeRange,
    search,
    setSearch,
    viewMode,
    setViewMode,
    selected,
    confirmClear,
    setConfirmClear,
    deleting,
    rows,
    filteredRows,
    paginatedRows,
    page: currentPage,
    setPage,
    pageSize,
    setPageSize,
    totalPages,
    startIndex,
    allSelected,
    toggleSelect,
    toggleSelectAll,
    doDelete,
    handleLogout,
    fetchTab,
    fetchStats,
    getBadge,
  };
}
