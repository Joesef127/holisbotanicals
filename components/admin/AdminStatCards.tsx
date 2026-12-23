import React from 'react';
import { ShoppingBag, CheckCircle, Banknote, TrendingUp } from 'lucide-react';
import { Stats } from './adminTypes';

interface AdminStatCardsProps {
  stats: Stats;
}

const AdminStatCards: React.FC<AdminStatCardsProps> = ({ stats }) => {
  const revenue = stats.revenue ?? 0;
  const avgOrderValue = stats.paidOrders > 0 ? Math.round(revenue / stats.paidOrders) : 0;
  const confirmationRate =
    stats.orders > 0 ? Math.round((stats.paidOrders / stats.orders) * 100) : 0;

  const cards = [
    {
      label: 'Confirmed Revenue',
      value: `₦${revenue.toLocaleString('en-NG')}`,
      sub: `${stats.paidOrders} confirmed order${stats.paidOrders === 1 ? '' : 's'}`,
      icon: <Banknote className="w-5 h-5" />,
      color: 'text-emerald-700 bg-emerald-50',
    },
    {
      label: 'Total Orders',
      value: stats.orders,
      sub: stats.orders > 0 ? `${confirmationRate}% confirmation rate` : 'No orders yet',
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
      icon: <CheckCircle className="w-5 h-5" />,
      color: 'text-green-600 bg-green-50',
    },
    {
      label: 'Avg. Order Value',
      value: `₦${avgOrderValue.toLocaleString('en-NG')}`,
      sub: 'Per confirmed order',
      icon: <TrendingUp className="w-5 h-5" />,
      color: 'text-primary bg-primary/10',
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
      {cards.map((card) => (
        <div key={card.label} className="bg-white border border-border rounded-xl p-4 flex flex-col gap-2 shadow-xs">
          <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${card.color}`}>
            {card.icon}
          </div>
          <p className="text-xl sm:text-2xl font-bold text-text truncate">{card.value}</p>
          <div>
            <p className="text-xs font-medium text-text-muted">{card.label}</p>
            {card.sub && <p className="text-[11px] text-text-muted/80 mt-0.5">{card.sub}</p>}
          </div>
        </div>
      ))}
    </div>
  );
};

export default AdminStatCards;
