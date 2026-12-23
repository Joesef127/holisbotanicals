import { NIGERIAN_STATES } from '../../utils/delivery';

export type AnalyticsRange = '7d' | '30d' | '90d' | '12m' | 'all';

export interface AnalyticsOrderRow {
  id: number;
  totalAmount: number;
  paymentStatus: string | null;
  paymentMethod: string | null;
  itemsOrdered: string | null;
  shippingAddress: string | null;
  createdAt: Date | string;
}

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

export interface ProductMixBucket {
  revenue: number;
  orders: number;
}

export interface PaymentMixBucket {
  count: number;
  revenue: number;
}

export interface TopStateEntry {
  state: string;
  orders: number;
  revenue: number;
}

export interface AnalyticsResponse {
  range: AnalyticsRange;
  summary: AnalyticsSummary;
  deltas: AnalyticsDeltas | null;
  series: AnalyticsPoint[];
  productMix: {
    prostanone: ProductMixBucket;
    menoset: ProductMixBucket;
    other: ProductMixBucket;
  };
  paymentMix: {
    onlinePaid: PaymentMixBucket;
    cod: PaymentMixBucket;
    pendingOrFailed: PaymentMixBucket;
  };
  topStates: TopStateEntry[];
}

const VALID_RANGES = new Set<AnalyticsRange>(['7d', '30d', '90d', '12m', 'all']);
const PAID_STATUSES = new Set(['success', 'completed', 'paid']);
const COD_METHOD = 'Cash on Delivery (COD)';

export function isValidAnalyticsRange(val: string | undefined | null): val is AnalyticsRange {
  return typeof val === 'string' && VALID_RANGES.has(val as AnalyticsRange);
}

function isOnlinePaid(row: AnalyticsOrderRow): boolean {
  return PAID_STATUSES.has((row.paymentStatus ?? '').toLowerCase());
}

function isCod(row: AnalyticsOrderRow): boolean {
  return row.paymentMethod === COD_METHOD;
}

function isConfirmed(row: AnalyticsOrderRow): boolean {
  return isOnlinePaid(row) || isCod(row);
}

function toDate(d: Date | string): Date {
  return d instanceof Date ? d : new Date(d);
}

function startOfDay(d: Date): Date {
  const out = new Date(d);
  out.setHours(0, 0, 0, 0);
  return out;
}

function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0);
}

function dayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function monthKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function shortDayLabel(d: Date): string {
  return d.toLocaleDateString('en-NG', { month: 'short', day: 'numeric' });
}

function shortMonthLabel(d: Date): string {
  return d.toLocaleDateString('en-NG', { month: 'short', year: '2-digit' });
}

function pctDelta(current: number, previous: number): number | null {
  if (previous === 0 && current === 0) return null;
  if (previous === 0 && current > 0) return 100;
  return Math.round(((current - previous) / previous) * 100);
}

function extractState(address: string | null): string | null {
  if (!address || !address.trim()) return null;
  const parts = address
    .split(',')
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);

  // Check trailing comma segment first (most addresses end with ", Lagos" or ", FCT (Abuja)")
  for (let i = parts.length - 1; i >= 0; i--) {
    const seg = parts[i];
    const exact = NIGERIAN_STATES.find((s) => s.toLowerCase() === seg);
    if (exact) return exact;
    if (seg.includes('abuja') || seg === 'fct') return 'FCT (Abuja)';
  }

  // Fallback: scan full address string
  const lower = address.toLowerCase();
  if (lower.includes('abuja') || lower.includes('fct')) return 'FCT (Abuja)';
  for (const st of NIGERIAN_STATES) {
    const re = new RegExp(`\\b${st.toLowerCase().replace(/[()]/g, '\\$&')}\\b`, 'i');
    if (re.test(lower)) return st;
  }
  return null;
}

function summarize(rows: AnalyticsOrderRow[]): AnalyticsSummary {
  let revenue = 0;
  let confirmedOrders = 0;
  let onlinePaidOrders = 0;
  let codOrders = 0;
  let onlineAttempted = 0;
  let onlineCompleted = 0;

  for (const row of rows) {
    const paid = isOnlinePaid(row);
    const cod = isCod(row);
    if (paid) {
      onlinePaidOrders += 1;
      onlineCompleted += 1;
    }
    if (cod) {
      codOrders += 1;
    } else {
      onlineAttempted += 1;
    }
    if (paid || cod) {
      confirmedOrders += 1;
      revenue += Number(row.totalAmount) || 0;
    }
  }

  return {
    revenue,
    totalOrders: rows.length,
    confirmedOrders,
    onlinePaidOrders,
    codOrders,
    avgOrderValue: confirmedOrders > 0 ? Math.round(revenue / confirmedOrders) : 0,
    onlineAttempted,
    onlineCompleted,
    onlineConversionRate:
      onlineAttempted > 0 ? Math.round((onlineCompleted / onlineAttempted) * 100) : null,
  };
}

function buildBuckets(
  range: AnalyticsRange,
  now: Date,
  rows: AnalyticsOrderRow[],
): {
  currentStart: Date | null;
  prevStart: Date | null;
  prevEnd: Date | null;
  series: AnalyticsPoint[];
  findBucketKey: (d: Date) => string | null;
} {
  const endToday = new Date(now);
  endToday.setHours(23, 59, 59, 999);

  if (range === '7d' || range === '30d') {
    const days = range === '7d' ? 7 : 30;
    const currentStart = startOfDay(now);
    currentStart.setDate(currentStart.getDate() - (days - 1));
    const prevEnd = new Date(currentStart.getTime() - 1);
    const prevStart = new Date(currentStart);
    prevStart.setDate(prevStart.getDate() - days);

    const series: AnalyticsPoint[] = [];
    for (let i = 0; i < days; i++) {
      const d = new Date(currentStart);
      d.setDate(currentStart.getDate() + i);
      series.push({
        key: dayKey(d),
        label: shortDayLabel(d),
        revenue: 0,
        orders: 0,
        confirmed: 0,
      });
    }
    return {
      currentStart,
      prevStart,
      prevEnd,
      series,
      findBucketKey: (d: Date) => dayKey(d),
    };
  }

  if (range === '90d') {
    const days = 91; // 13 full weeks
    const currentStart = startOfDay(now);
    currentStart.setDate(currentStart.getDate() - (days - 1));
    const prevEnd = new Date(currentStart.getTime() - 1);
    const prevStart = new Date(currentStart);
    prevStart.setDate(prevStart.getDate() - days);

    const series: AnalyticsPoint[] = [];
    for (let w = 0; w < 13; w++) {
      const d = new Date(currentStart);
      d.setDate(currentStart.getDate() + w * 7);
      series.push({
        key: `w-${w}`,
        label: shortDayLabel(d),
        revenue: 0,
        orders: 0,
        confirmed: 0,
      });
    }

    const msPerWeek = 7 * 24 * 60 * 60 * 1000;
    return {
      currentStart,
      prevStart,
      prevEnd,
      series,
      findBucketKey: (d: Date) => {
        const idx = Math.floor((startOfDay(d).getTime() - currentStart.getTime()) / msPerWeek);
        if (idx < 0 || idx >= 13) return null;
        return `w-${idx}`;
      },
    };
  }

  if (range === '12m') {
    const currentStart = new Date(now.getFullYear(), now.getMonth() - 11, 1, 0, 0, 0, 0);
    const prevEnd = new Date(currentStart.getTime() - 1);
    const prevStart = new Date(now.getFullYear(), now.getMonth() - 23, 1, 0, 0, 0, 0);

    const series: AnalyticsPoint[] = [];
    for (let i = 0; i < 12; i++) {
      const d = new Date(currentStart.getFullYear(), currentStart.getMonth() + i, 1);
      series.push({
        key: monthKey(d),
        label: shortMonthLabel(d),
        revenue: 0,
        orders: 0,
        confirmed: 0,
      });
    }
    return {
      currentStart,
      prevStart,
      prevEnd,
      series,
      findBucketKey: (d: Date) => monthKey(d),
    };
  }

  // 'all': earliest order month (or last 6 months when empty) through current month
  const currentMonth = startOfMonth(now);
  let earliest = new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 5, 1);
  for (const row of rows) {
    const d = toDate(row.createdAt);
    if (!Number.isNaN(d.getTime())) {
      const m = startOfMonth(d);
      if (m < earliest) earliest = m;
    }
  }

  const series: AnalyticsPoint[] = [];
  const cursor = new Date(earliest);
  while (cursor <= currentMonth && series.length < 120) {
    series.push({
      key: monthKey(cursor),
      label: shortMonthLabel(cursor),
      revenue: 0,
      orders: 0,
      confirmed: 0,
    });
    cursor.setMonth(cursor.getMonth() + 1);
  }

  return {
    currentStart: null,
    prevStart: null,
    prevEnd: null,
    series,
    findBucketKey: (d: Date) => monthKey(d),
  };
}

export function computeOrderAnalytics(
  rows: AnalyticsOrderRow[],
  range: AnalyticsRange,
  options?: {
    now?: Date;
    prostanoneNames?: string[];
    menosetNames?: string[];
  },
): AnalyticsResponse {
  const now = options?.now ?? new Date();
  const normalizedRows = rows.filter((r) => !Number.isNaN(toDate(r.createdAt).getTime()));

  const { currentStart, prevStart, prevEnd, series, findBucketKey } = buildBuckets(
    range,
    now,
    normalizedRows,
  );

  const currentRows = currentStart
    ? normalizedRows.filter((r) => {
        const t = toDate(r.createdAt);
        return t >= currentStart && t <= now;
      })
    : normalizedRows;

  const previousRows =
    prevStart && prevEnd
      ? normalizedRows.filter((r) => {
          const t = toDate(r.createdAt);
          return t >= prevStart && t <= prevEnd;
        })
      : [];

  const summary = summarize(currentRows);
  const deltas: AnalyticsDeltas | null =
    range === 'all'
      ? null
      : (() => {
          const prevSummary = summarize(previousRows);
          return {
            revenuePct: pctDelta(summary.revenue, prevSummary.revenue),
            ordersPct: pctDelta(summary.totalOrders, prevSummary.totalOrders),
            confirmedPct: pctDelta(summary.confirmedOrders, prevSummary.confirmedOrders),
            aovPct: pctDelta(summary.avgOrderValue, prevSummary.avgOrderValue),
          };
        })();

  // Fill series buckets
  const bucketMap = new Map<string, AnalyticsPoint>();
  for (const pt of series) bucketMap.set(pt.key, pt);

  for (const row of currentRows) {
    const key = findBucketKey(toDate(row.createdAt));
    if (!key) continue;
    const bucket = bucketMap.get(key);
    if (!bucket) continue;
    bucket.orders += 1;
    if (isConfirmed(row)) {
      bucket.confirmed += 1;
      bucket.revenue += Number(row.totalAmount) || 0;
    }
  }

  // Product mix (confirmed orders in range)
  const prosTerms = [
    'prostanone',
    ...(options?.prostanoneNames ?? []).map((n) => n.trim().toLowerCase()).filter(Boolean),
  ];
  const menoTerms = [
    'menoset',
    ...(options?.menosetNames ?? []).map((n) => n.trim().toLowerCase()).filter(Boolean),
  ];

  const productMix = {
    prostanone: { revenue: 0, orders: 0 },
    menoset: { revenue: 0, orders: 0 },
    other: { revenue: 0, orders: 0 },
  };

  // Payment mix (all orders in range)
  const paymentMix = {
    onlinePaid: { count: 0, revenue: 0 },
    cod: { count: 0, revenue: 0 },
    pendingOrFailed: { count: 0, revenue: 0 },
  };

  // State leaderboard (confirmed orders in range)
  const stateMap = new Map<string, { state: string; orders: number; revenue: number }>();

  for (const row of currentRows) {
    const amount = Number(row.totalAmount) || 0;
    const paid = isOnlinePaid(row);
    const cod = isCod(row);

    if (paid) {
      paymentMix.onlinePaid.count += 1;
      paymentMix.onlinePaid.revenue += amount;
    } else if (cod) {
      paymentMix.cod.count += 1;
      paymentMix.cod.revenue += amount;
    } else {
      paymentMix.pendingOrFailed.count += 1;
      paymentMix.pendingOrFailed.revenue += amount;
    }

    if (!paid && !cod) continue;

    // Product attribution
    const itemsLower = (row.itemsOrdered ?? '').toLowerCase();
    const hasPros = prosTerms.some((t) => itemsLower.includes(t));
    const hasMeno = menoTerms.some((t) => itemsLower.includes(t));
    if (hasPros && hasMeno) {
      const half = Math.round(amount / 2);
      productMix.prostanone.orders += 1;
      productMix.prostanone.revenue += half;
      productMix.menoset.orders += 1;
      productMix.menoset.revenue += amount - half;
    } else if (hasMeno) {
      productMix.menoset.orders += 1;
      productMix.menoset.revenue += amount;
    } else if (hasPros) {
      productMix.prostanone.orders += 1;
      productMix.prostanone.revenue += amount;
    } else {
      productMix.other.orders += 1;
      productMix.other.revenue += amount;
    }

    // State attribution
    const st = extractState(row.shippingAddress);
    if (st) {
      const existing = stateMap.get(st) ?? { state: st, orders: 0, revenue: 0 };
      existing.orders += 1;
      existing.revenue += amount;
      stateMap.set(st, existing);
    }
  }

  const topStates = Array.from(stateMap.values())
    .sort((a, b) => b.orders - a.orders || b.revenue - a.revenue)
    .slice(0, 5);

  return {
    range,
    summary,
    deltas,
    series,
    productMix,
    paymentMix,
    topStates,
  };
}
