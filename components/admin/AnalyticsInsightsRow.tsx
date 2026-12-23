import React from 'react';
import { MapPin, PieChart, CreditCard } from 'lucide-react';
import { AnalyticsResponse } from './adminTypes';

interface AnalyticsInsightsRowProps {
  analytics: AnalyticsResponse | null;
  loading?: boolean;
}

const AnalyticsInsightsRow: React.FC<AnalyticsInsightsRowProps> = ({ analytics, loading }) => {
  if (loading && !analytics) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-52 rounded-2xl bg-white border border-border animate-pulse" />
        ))}
      </div>
    );
  }

  if (!analytics) return null;

  const { productMix, paymentMix, topStates, summary } = analytics;

  const totalProductRev =
    productMix.prostanone.revenue + productMix.menoset.revenue + productMix.other.revenue;
  const prosPct = totalProductRev > 0 ? Math.round((productMix.prostanone.revenue / totalProductRev) * 100) : 0;
  const menoPct = totalProductRev > 0 ? Math.round((productMix.menoset.revenue / totalProductRev) * 100) : 0;

  const confirmedCount = paymentMix.onlinePaid.count + paymentMix.cod.count;
  const onlineSharePct =
    confirmedCount > 0 ? Math.round((paymentMix.onlinePaid.count / confirmedCount) * 100) : 0;
  const codSharePct = confirmedCount > 0 ? 100 - onlineSharePct : 0;

  const maxStateOrders = topStates.length > 0 ? topStates[0].orders : 1;

  // SVG donut math
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const convRate = summary.onlineConversionRate ?? 0;
  const strokeDashoffset = circumference * (1 - convRate / 100);

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
      {/* 1. Product & Payment Mix */}
      <section className="bg-white border border-border rounded-2xl p-5 shadow-xs flex flex-col gap-5">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
            <PieChart className="w-4 h-4" />
          </div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-text-muted">
            Product &amp; Payment Mix
          </h3>
        </div>

        {/* Prostanone vs Menoset revenue */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-text">Revenue by Product</span>
            <span className="text-text-muted">₦{totalProductRev.toLocaleString('en-NG')}</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-background overflow-hidden flex">
            {totalProductRev > 0 ? (
              <>
                <div
                  style={{ width: `${prosPct}%` }}
                  className="bg-primary h-full transition-all duration-300"
                />
                <div
                  style={{ width: `${menoPct}%` }}
                  className="bg-rose-400 h-full transition-all duration-300"
                />
                {productMix.other.revenue > 0 && (
                  <div
                    style={{ width: `${Math.max(0, 100 - prosPct - menoPct)}%` }}
                    className="bg-amber-400 h-full transition-all duration-300"
                  />
                )}
              </>
            ) : null}
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px] text-text-muted">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-primary shrink-0" />
              <span className="truncate">
                Prostanone <strong className="text-text">{prosPct}%</strong>
              </span>
            </div>
            <div className="flex items-center gap-1.5 min-w-0 justify-end">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-400 shrink-0" />
              <span className="truncate">
                Menoset <strong className="text-text">{menoPct}%</strong>
              </span>
            </div>
          </div>
        </div>

        {/* Online vs COD orders */}
        <div className="space-y-2 pt-3 border-t border-border/70">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-text">Payment Method Share</span>
            <span className="text-text-muted">{confirmedCount} confirmed</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-background overflow-hidden flex">
            {confirmedCount > 0 ? (
              <>
                <div
                  style={{ width: `${onlineSharePct}%` }}
                  className="bg-emerald-500 h-full transition-all duration-300"
                />
                <div
                  style={{ width: `${codSharePct}%` }}
                  className="bg-amber-400 h-full transition-all duration-300"
                />
              </>
            ) : null}
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px] text-text-muted">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
              <span className="truncate">
                Online <strong className="text-text">{onlineSharePct}%</strong>
              </span>
            </div>
            <div className="flex items-center gap-1.5 min-w-0 justify-end">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0" />
              <span className="truncate">
                COD <strong className="text-text">{codSharePct}%</strong>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Top Delivery States */}
      <section className="bg-white border border-border rounded-2xl p-5 shadow-xs flex flex-col">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
            <MapPin className="w-4 h-4" />
          </div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-text-muted">
            Top Delivery States
          </h3>
        </div>

        {topStates.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-xs text-text-muted text-center py-6">
            No confirmed state deliveries in this period yet.
          </div>
        ) : (
          <ul className="space-y-3 flex-1">
            {topStates.map((entry, idx) => {
              const widthPct = Math.max(8, Math.round((entry.orders / maxStateOrders) * 100));
              return (
                <li key={entry.state} className="space-y-1">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-semibold text-text truncate">
                      <span className="text-text-muted mr-1.5">{idx + 1}.</span>
                      {entry.state}
                    </span>
                    <span className="text-[11px] text-text-muted whitespace-nowrap">
                      <strong className="text-text">{entry.orders}</strong> · ₦
                      {entry.revenue.toLocaleString('en-NG')}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-background overflow-hidden">
                    <div
                      style={{ width: `${widthPct}%` }}
                      className="h-full rounded-full bg-primary/85 transition-all duration-300"
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* 3. Online Payment Conversion */}
      <section className="bg-white border border-border rounded-2xl p-5 shadow-xs flex flex-col">
        <div className="flex items-center gap-2 mb-3">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <CreditCard className="w-4 h-4" />
          </div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-text-muted">
            Online Payment Conversion
          </h3>
        </div>

        <div className="flex-1 flex items-center gap-5">
          <div className="relative w-24 h-24 shrink-0">
            <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke="var(--color-border)"
                strokeWidth="10"
              />
              {summary.onlineConversionRate !== null && (
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-all duration-500"
                />
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-lg font-bold text-text">
                {summary.onlineConversionRate !== null ? `${summary.onlineConversionRate}%` : '—'}
              </span>
            </div>
          </div>

          <dl className="flex-1 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-text-muted">Completed</dt>
              <dd className="font-semibold text-emerald-700">{summary.onlineCompleted}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-text-muted">Pending / Failed</dt>
              <dd className="font-semibold text-amber-700">{paymentMix.pendingOrFailed.count}</dd>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-border/70">
              <dt className="text-text-muted">COD Orders</dt>
              <dd className="font-semibold text-text">{paymentMix.cod.count}</dd>
            </div>
          </dl>
        </div>
      </section>
    </div>
  );
};

export default AnalyticsInsightsRow;
