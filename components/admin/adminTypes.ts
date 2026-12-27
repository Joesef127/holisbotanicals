export type Tab = 'orders' | 'distributors' | 'subscribers' | 'contacts';
export type TimeRange = '1h' | '12h' | 'today' | '3d' | '7d' | '30d' | '365d' | 'all';
export type ViewMode = 'table' | 'cards';

export const DEFAULT_PAGE_SIZE = 10;
export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

export interface Stats {
  orders: number;
  paidOrders: number;
  codOrders?: number;
  onlinePaidOrders?: number;
  revenue?: number;
  distributors: number;
  subscribers: number;
  contacts: number;
}

export const TIME_OPTIONS: { value: TimeRange; label: string }[] = [
  { value: '1h', label: 'Last Hour' },
  { value: '12h', label: 'Last 12 Hours' },
  { value: 'today', label: 'Today' },
  { value: '3d', label: '3 Days' },
  { value: '7d', label: 'Weekly' },
  { value: '30d', label: 'Monthly' },
  { value: '365d', label: 'Annual' },
  { value: 'all', label: 'All Time' },
];

export function getTimeCutoff(range: TimeRange): Date | null {
  if (range === 'all') return null;
  const now = new Date();
  if (range === '1h') { now.setHours(now.getHours() - 1); return now; }
  if (range === '12h') { now.setHours(now.getHours() - 12); return now; }
  if (range === 'today') { now.setHours(now.getHours() - 24); return now; }
  const days: Record<string, number> = { '3d': 3, '7d': 7, '30d': 30, '365d': 365 };
  now.setDate(now.getDate() - days[range]);
  return now;
}

export type AnalyticsRange = '7d' | '30d' | '90d' | '12m' | 'all';

export interface AnalyticsSummary {
  revenue: number;
  totalOrders: number;
  confirmedOrders: number;
  onlinePaidOrders: number;
  codOrders: number;
  avgOrderValue: number;
  onlineAttempted: number;
  onlineCompleted: number;
  onlineConversionRate: number | null;
}

export interface AnalyticsDeltas {
  revenuePct: number | null;
  ordersPct: number | null;
  confirmedPct: number | null;
  aovPct: number | null;
}

export interface AnalyticsPoint {
  key: string;
  label: string;
  revenue: number;
  orders: number;
  confirmed: number;
}

export interface AnalyticsResponse {
  range: AnalyticsRange;
  summary: AnalyticsSummary;
  deltas: AnalyticsDeltas | null;
  series: AnalyticsPoint[];
  productMix: {
    prostanone: { revenue: number; orders: number };
    menoset: { revenue: number; orders: number };
    other: { revenue: number; orders: number };
  };
  paymentMix: {
    onlinePaid: { count: number; revenue: number };
    cod: { count: number; revenue: number };
    pendingOrFailed: { count: number; revenue: number };
  };
  topStates: Array<{
    state: string;
    orders: number;
    revenue: number;
  }>;
}
