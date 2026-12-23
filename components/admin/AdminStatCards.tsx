import React from 'react';
import {
  ShoppingBag,
  CheckCircle,
  Banknote,
  TrendingUp,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
} from 'lucide-react';
import { AnalyticsDeltas, Stats } from './adminTypes';

interface AdminStatCardsProps {
  stats: Stats;
  deltas?: AnalyticsDeltas | null;
  comparisonLabel?: string;
}

const DeltaPill: React.FC<{ value: number | null | undefined; title?: string }> = ({
  value,
  title,
}) => {
  if (value === null || value === undefined) return null;

  if (value > 0) {
    return (
      <span
        title={title}
        className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70"
      >
        <ArrowUpRight className="w-3 h-3" />+{value}%
      </span>
    );
  }
  if (value < 0) {
    return (
      <span
        title={title}
        className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200/70"
      >
        <ArrowDownRight className="w-3 h-3" />
        {value}%
      </span>
    );
  }
  return (
    <span
      title={title}
      className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-background text-text-muted border border-border"
    >
      <Minus className="w-3 h-3" />0%
    </span>
  );
};

const AdminStatCards: React.FC<AdminStatCardsProps> = ({
  stats,
  deltas,
  comparisonLabel,
}) => {
  const revenue = stats.revenue ?? 0;
  const avgOrderValue = stats.paidOrders > 0 ? Math.round(revenue / stats.paidOrders) : 0;
  const confirmationRate =
    stats.orders > 0 ? Math.round((stats.paidOrders / stats.orders) * 100) : 0;

  const cards = [
    {
      label: 'Confirmed Revenue',
      value: `₦${revenue.toLocaleString('en-NG')}`,
      sub: `${stats.paidOrders} confirmed order${stats.paidOrders === 1 ? '' : 's'}`,
      delta: deltas?.revenuePct,
      icon: <Banknote className="w-5 h-5" />,
      color: 'text-emerald-700 bg-emerald-50',
    },
    {
      label: 'Total Orders',
      value: stats.orders,
      sub: stats.orders > 0 ? `${confirmationRate}% confirmation rate` : 'No orders yet',
      delta: deltas?.ordersPct,
      icon: <ShoppingBag className="w-5 h-5" />,
      color: 'text-blue-600 bg-blue-50',
    },
    {
      label: 'Paid / COD',
      value: stats.paidOrders,
      sub:
        stats.onlinePaidOrders !== undefined && stats.codOrders !== undefined
          ? `${stats.onlinePaidOrders} online · ${stats.codOrders} COD`
          : 'Confirmed orders',
      delta: deltas?.confirmedPct,
      icon: <CheckCircle className="w-5 h-5" />,
      color: 'text-green-600 bg-green-50',
    },
    {
      label: 'Avg. Order Value',
      value: `₦${avgOrderValue.toLocaleString('en-NG')}`,
      sub: comparisonLabel ? `Per confirmed order · ${comparisonLabel}` : 'Per confirmed order',
      delta: deltas?.aovPct,
      icon: <TrendingUp className="w-5 h-5" />,
      color: 'text-primary bg-primary/10',
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
      {cards.map((card) => (
        <div
          key={card.label}
          className="bg-white border border-border rounded-xl p-4 flex flex-col gap-2 shadow-xs"
        >
          <div className="flex items-start justify-between gap-2">
            <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${card.color}`}>
              {card.icon}
            </div>
            <DeltaPill value={card.delta} title={comparisonLabel} />
          </div>
          <p className="text-xl sm:text-2xl font-bold text-text truncate">{card.value}</p>
          <div>
            <p className="text-xs font-medium text-text-muted">{card.label}</p>
            {card.sub && <p className="text-[11px] text-text-muted/80 mt-0.5 truncate">{card.sub}</p>}
          </div>
        </div>
      ))}
    </div>
  );
};

export default AdminStatCards;
