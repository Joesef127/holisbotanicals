import React, { useMemo, useState } from 'react';
import { BarChart2, TrendingUp } from 'lucide-react';
import { AnalyticsPoint, AnalyticsRange } from './adminTypes';

interface AnalyticsTrendChartProps {
  series: AnalyticsPoint[];
  range: AnalyticsRange;
  onRangeChange: (range: AnalyticsRange) => void;
  loading?: boolean;
}

type MetricKey = 'revenue' | 'orders';
type ChartType = 'area' | 'bars';

const RANGE_OPTIONS: { value: AnalyticsRange; label: string }[] = [
  { value: '7d', label: '7D' },
  { value: '30d', label: '30D' },
  { value: '90d', label: '90D' },
  { value: '12m', label: '12M' },
  { value: 'all', label: 'All' },
];

function formatCompactAxis(val: number, metric: MetricKey): string {
  if (metric === 'revenue') {
    if (val >= 1_000_000) return `₦${(val / 1_000_000).toFixed(val % 1_000_000 === 0 ? 0 : 1)}M`;
    if (val >= 1_000) return `₦${Math.round(val / 1_000)}k`;
    return `₦${Math.round(val)}`;
  }
  return String(Math.round(val));
}

function niceMax(maxVal: number, metric: MetricKey): number {
  if (maxVal <= 0) return metric === 'revenue' ? 10000 : 4;
  if (metric === 'orders') {
    return Math.max(4, Math.ceil(maxVal / 4) * 4);
  }
  const magnitude = Math.pow(10, Math.floor(Math.log10(maxVal)));
  const normalized = maxVal / magnitude;
  let nice = 10;
  if (normalized <= 1) nice = 1;
  else if (normalized <= 2) nice = 2;
  else if (normalized <= 5) nice = 5;
  return nice * magnitude;
}

const SVG_W = 680;
const SVG_H = 240;
const PAD_LEFT = 56;
const PAD_RIGHT = 18;
const PAD_TOP = 18;
const PAD_BOTTOM = 30;
const INNER_W = SVG_W - PAD_LEFT - PAD_RIGHT;
const INNER_H = SVG_H - PAD_TOP - PAD_BOTTOM;

const AnalyticsTrendChart: React.FC<AnalyticsTrendChartProps> = ({
  series,
  range,
  onRangeChange,
  loading = false,
}) => {
  const [metric, setMetric] = useState<MetricKey>('revenue');
  const [chartType, setChartType] = useState<ChartType>('area');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const totalForMetric = useMemo(
    () =>
      series.reduce(
        (acc, pt) => acc + (metric === 'revenue' ? pt.revenue : pt.orders),
        0,
      ),
    [series, metric],
  );

  const maxDataVal = useMemo(
    () =>
      series.reduce(
        (m, pt) => Math.max(m, metric === 'revenue' ? pt.revenue : pt.orders),
        0,
      ),
    [series, metric],
  );

  const yMax = useMemo(() => niceMax(maxDataVal, metric), [maxDataVal, metric]);

  const points = useMemo(() => {
    const count = Math.max(series.length, 1);
    return series.map((pt, i) => {
      const value = metric === 'revenue' ? pt.revenue : pt.orders;
      const x =
        count === 1
          ? PAD_LEFT + INNER_W / 2
          : PAD_LEFT + (i / (count - 1)) * INNER_W;
      const y = PAD_TOP + INNER_H - (value / yMax) * INNER_H;
      return { ...pt, value, x, y };
    });
  }, [series, metric, yMax]);

  const linePath = useMemo(() => {
    if (points.length === 0) return '';
    return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  }, [points]);

  const areaPath = useMemo(() => {
    if (points.length === 0) return '';
    const baseY = PAD_TOP + INNER_H;
    return `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${baseY} L ${points[0].x.toFixed(1)} ${baseY} Z`;
  }, [linePath, points]);

  const xLabelStride = useMemo(() => {
    if (series.length <= 8) return 1;
    if (series.length <= 14) return 2;
    if (series.length <= 31) return 5;
    return Math.ceil(series.length / 6);
  }, [series.length]);

  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const hovered = hoverIdx !== null && points[hoverIdx] ? points[hoverIdx] : null;
  const barWidth = series.length > 0 ? Math.max(4, Math.min(28, (INNER_W / series.length) * 0.66)) : 12;

  return (
    <section className="bg-white border border-border rounded-2xl p-5 shadow-xs flex flex-col">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between mb-4">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-text-muted">
            Revenue &amp; Orders Trend
          </h2>
          <p className="text-2xl font-bold text-text mt-1">
            {metric === 'revenue'
              ? `₦${totalForMetric.toLocaleString('en-NG')}`
              : `${totalForMetric.toLocaleString('en-NG')} order${totalForMetric === 1 ? '' : 's'}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Metric toggle */}
          <div className="inline-flex items-center p-0.5 rounded-lg bg-background border border-border">
            {(['revenue', 'orders'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMetric(m)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold capitalize transition-colors cursor-pointer ${
                  metric === m
                    ? 'bg-white text-primary shadow-xs'
                    : 'text-text-muted hover:text-text'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          {/* Chart style toggle */}
          <div className="inline-flex items-center p-0.5 rounded-lg bg-background border border-border">
            <button
              type="button"
              onClick={() => setChartType('area')}
              aria-label="Area chart"
              title="Area chart"
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                chartType === 'area'
                  ? 'bg-white text-primary shadow-xs'
                  : 'text-text-muted hover:text-text'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setChartType('bars')}
              aria-label="Bar chart"
              title="Bar chart"
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                chartType === 'bars'
                  ? 'bg-white text-primary shadow-xs'
                  : 'text-text-muted hover:text-text'
              }`}
            >
              <BarChart2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Date range pills */}
      <div className="flex flex-wrap items-center gap-1.5 mb-4">
        {RANGE_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => onRangeChange(opt.value)}
            className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
              range === opt.value
                ? 'bg-primary text-white border-primary'
                : 'bg-background text-text-muted border-border hover:border-primary/40 hover:text-primary'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Chart SVG container */}
      <div className="relative flex-1 min-h-[240px]">
        {loading && series.length === 0 ? (
          <div className="h-[240px] rounded-xl bg-background animate-pulse" />
        ) : (
          <svg
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className={`w-full h-[240px] overflow-visible ${loading ? 'opacity-60 transition-opacity' : ''}`}
            role="img"
            aria-label={`${metric === 'revenue' ? 'Confirmed revenue' : 'Orders'} trend chart`}
            onMouseLeave={() => setHoverIdx(null)}
          >
            <defs>
              <linearGradient id="analyticsAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--color-primary)" stopOpacity="0.28" />
                <stop offset="100%" stopColor="var(--color-primary)" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Horizontal grid lines + Y-axis labels */}
            {yTicks.map((t) => {
              const y = PAD_TOP + INNER_H - t * INNER_H;
              const val = t * yMax;
              return (
                <g key={t}>
                  <line
                    x1={PAD_LEFT}
                    y1={y}
                    x2={SVG_W - PAD_RIGHT}
                    y2={y}
                    stroke="var(--color-border)"
                    strokeDasharray={t === 0 ? undefined : '4 4'}
                    strokeWidth="1"
                  />
                  <text
                    x={PAD_LEFT - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="10"
                    fill="var(--color-text-muted)"
                  >
                    {formatCompactAxis(val, metric)}
                  </text>
                </g>
              );
            })}

            {/* Area + line */}
            {chartType === 'area' && points.length > 0 && (
              <>
                <path d={areaPath} fill="url(#analyticsAreaGrad)" />
                <path
                  d={linePath}
                  fill="none"
                  stroke="var(--color-primary)"
                  strokeWidth="2.25"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </>
            )}

            {/* Bars */}
            {chartType === 'bars' &&
              points.map((p, i) => {
                const count = Math.max(points.length, 1);
                const slot = INNER_W / count;
                const cx = PAD_LEFT + i * slot + slot / 2;
                const h = Math.max(0, (p.value / yMax) * INNER_H);
                const y = PAD_TOP + INNER_H - h;
                const isActive = hoverIdx === i;
                return (
                  <rect
                    key={p.key}
                    x={cx - barWidth / 2}
                    y={y}
                    width={barWidth}
                    height={h}
                    rx={Math.min(4, barWidth / 2)}
                    fill="var(--color-primary)"
                    fillOpacity={hoverIdx === null || isActive ? 0.9 : 0.35}
                  />
                );
              })}

            {/* Hover guide line */}
            {hovered && chartType === 'area' && (
              <>
                <line
                  x1={hovered.x}
                  y1={PAD_TOP}
                  x2={hovered.x}
                  y2={PAD_TOP + INNER_H}
                  stroke="var(--color-primary)"
                  strokeOpacity="0.35"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                <circle
                  cx={hovered.x}
                  cy={hovered.y}
                  r="4.5"
                  fill="var(--color-primary)"
                  stroke="var(--color-surface)"
                  strokeWidth="2"
                />
              </>
            )}

            {/* X-axis labels */}
            {points.map((p, i) => {
              const show = i === 0 || i === points.length - 1 || i % xLabelStride === 0;
              if (!show) return null;
              const cx =
                chartType === 'bars'
                  ? PAD_LEFT + (i * INNER_W) / Math.max(points.length, 1) + INNER_W / Math.max(points.length, 1) / 2
                  : p.x;
              return (
                <text
                  key={p.key}
                  x={cx}
                  y={SVG_H - 8}
                  textAnchor="middle"
                  fontSize="10"
                  fill="var(--color-text-muted)"
                >
                  {p.label}
                </text>
              );
            })}

            {/* Invisible interactive hit targets */}
            {points.map((p, i) => {
              const slot = INNER_W / Math.max(points.length, 1);
              const x =
                chartType === 'bars'
                  ? PAD_LEFT + i * slot
                  : Math.max(PAD_LEFT, p.x - slot / 2);
              return (
                <rect
                  key={`hit-${p.key}`}
                  x={x}
                  y={PAD_TOP}
                  width={slot}
                  height={INNER_H}
                  fill="transparent"
                  className="cursor-crosshair outline-none"
                  tabIndex={0}
                  onMouseEnter={() => setHoverIdx(i)}
                  onFocus={() => setHoverIdx(i)}
                  onBlur={() => setHoverIdx(null)}
                  aria-label={`${p.label}: ₦${p.revenue.toLocaleString('en-NG')}, ${p.confirmed} confirmed of ${p.orders} orders`}
                />
              );
            })}
          </svg>
        )}

        {/* Dynamic hover tooltip */}
        {hovered && (
          <div
            className="pointer-events-none absolute top-2 z-10 rounded-xl bg-white border border-border shadow-lg px-3 py-2 text-xs min-w-[165px]"
            style={{
              left: `${Math.min(Math.max((hovered.x / SVG_W) * 100, 14), 72)}%`,
              transform: 'translateX(-50%)',
            }}
          >
            <p className="font-bold text-text mb-1">{hovered.label}</p>
            <div className="flex items-center justify-between gap-4 text-text-muted">
              <span>Revenue</span>
              <span className="font-semibold text-primary">
                ₦{hovered.revenue.toLocaleString('en-NG')}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 text-text-muted mt-0.5">
              <span>Confirmed</span>
              <span className="font-semibold text-text">{hovered.confirmed}</span>
            </div>
            <div className="flex items-center justify-between gap-4 text-text-muted mt-0.5">
              <span>Total Orders</span>
              <span className="font-semibold text-text">{hovered.orders}</span>
            </div>
          </div>
        )}
      </div>

      {maxDataVal === 0 && !loading && (
        <p className="text-[11px] text-text-muted text-center mt-1">
          No order activity recorded in this period yet.
        </p>
      )}
    </section>
  );
};

export default AnalyticsTrendChart;
