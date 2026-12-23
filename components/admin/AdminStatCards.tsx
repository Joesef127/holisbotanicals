import React from 'react';
import { ShoppingBag, CheckCircle, Users, Mail, MessageSquare, Banknote } from 'lucide-react';
import { Stats } from './adminTypes';

interface AdminStatCardsProps {
  stats: Stats;
}

const AdminStatCards: React.FC<AdminStatCardsProps> = ({ stats }) => {
  const revenue = stats.revenue ?? 0;
  const cards = [
    {
      label: 'Confirmed Revenue',
      value: `₦${revenue.toLocaleString('en-NG')}`,
      sub:
        stats.paidOrders > 0
          ? `Avg ₦${Math.round(revenue / stats.paidOrders).toLocaleString('en-NG')} / order`
          : 'No confirmed orders yet',
      icon: <Banknote className="w-5 h-5" />,
      color: 'text-emerald-700 bg-emerald-50',
    },
    {
      label: 'Total Orders',
      value: stats.orders,
      sub: `${stats.paidOrders} confirmed`,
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
      label: 'Distributors',
      value: stats.distributors,
      icon: <Users className="w-5 h-5" />,
      color: 'text-purple-600 bg-purple-50',
    },
    {
      label: 'Subscribers',
      value: stats.subscribers,
      icon: <Mail className="w-5 h-5" />,
      color: 'text-orange-600 bg-orange-50',
    },
    {
      label: 'Messages',
      value: stats.contacts,
      icon: <MessageSquare className="w-5 h-5" />,
      color: 'text-rose-600 bg-rose-50',
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-4 mb-8">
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
