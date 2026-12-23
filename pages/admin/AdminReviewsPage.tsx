import React, { useMemo, useState } from 'react';
import {
  PlusCircle,
  Pencil,
  Trash2,
  RefreshCw,
  Star,
  Search,
  MessageSquareQuote,
  CheckCircle2,
} from 'lucide-react';
import { useSeoMeta } from '../../hooks/useSeoMeta';
import { useTestimonials } from '../../hooks/useTestimonials';
import { useAuth } from '../../context/AuthContext';
import { useModal } from '../../context/ModalContext';
import { API_BASE } from '../../lib/constants';
import { broadcastContentChange } from '../../utils/contentSync';
import type { Testimonial } from '../../types';
import Button from '../../components/Button';
import Skeleton from '../../components/skeleton-loaders/Skeleton';
import TestimonialEditModal from '../../components/prostanone/TestimonialEditModal';

type ProductTab = 'prostanone' | 'menoset';

const AdminReviewsPage: React.FC = () => {
  useSeoMeta({
    title: 'Manage Reviews | Admin',
    description: 'Restricted access.',
    url: '/admin/reviews',
    noindex: true,
  });

  const pros = useTestimonials('prostanone');
  const meno = useTestimonials('menoset');
  const { token } = useAuth();
  const { showConfirm, showAlert } = useModal();

  const [activeTab, setActiveTab] = useState<ProductTab>('prostanone');
  const [search, setSearch] = useState('');
  const [ratingFilter, setRatingFilter] = useState<string>('all');
  const [editing, setEditing] = useState<Testimonial | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const current = activeTab === 'menoset' ? meno : pros;

  const filtered = useMemo(() => {
    let rows = current.testimonials;
    if (ratingFilter !== 'all') {
      const r = Number(ratingFilter);
      rows = rows.filter((t) => (t.rating ?? 5) === r);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      rows = rows.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.text.toLowerCase().includes(q) ||
          (t.location ?? '').toLowerCase().includes(q),
      );
    }
    return rows;
  }, [current.testimonials, ratingFilter, search]);

  const flash = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleDelete = async (item: Testimonial) => {
    const confirmed = await showConfirm({
      title: 'Delete Review',
      message: `Remove review by "${item.name}" permanently? This cannot be undone.`,
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel',
      destructive: true,
    });
    if (!confirmed) return;

    setDeletingId(item.id);
    try {
      const res = await fetch(`${API_BASE}/api/testimonials/${item.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        await showAlert({
          title: 'Delete Failed',
          message: data.error || 'Failed to delete review. Please try again.',
        });
        return;
      }
      broadcastContentChange({ resource: 'testimonials', productId: activeTab });
      await current.refetch();
      flash(`Deleted review by "${item.name}" — live storefront updated.`);
    } catch {
      await showAlert({
        title: 'Network Error',
        message: 'Could not connect to the server. Please check your connection.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-text">Reviews &amp; Testimonials</h1>
          <p className="text-sm text-text-muted mt-1">
            Add, edit, or remove customer testimonials across Prostanone and Menoset.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void current.refetch()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-border bg-white text-sm font-medium text-text-muted hover:text-primary hover:border-primary/40 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${current.loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
            className="gap-2"
          >
            <PlusCircle className="w-4 h-4" />
            Add Review
          </Button>
        </div>
      </div>

      {/* Product Tabs */}
      <div className="flex gap-2 border-b border-border mb-6">
        {(
          [
            { key: 'prostanone', label: 'Prostanone', count: pros.testimonials.length },
            { key: 'menoset', label: 'Menoset', count: meno.testimonials.length },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors -mb-px ${
              activeTab === tab.key
                ? 'border-primary text-primary'
                : 'border-transparent text-text-muted hover:text-text'
            }`}
          >
            <MessageSquareQuote className="w-4 h-4" />
            {tab.label}
            <span className="text-xs bg-white border border-border rounded-full px-2 py-0.5">
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {feedback && (
        <div className="mb-6 flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Search & Rating Filter */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by customer name, location, or review text…"
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
          />
        </div>
        <select
          value={ratingFilter}
          onChange={(e) => setRatingFilter(e.target.value)}
          className="px-4 py-2.5 rounded-xl border border-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/25"
        >
          <option value="all">All Ratings</option>
          <option value="5">5 Stars</option>
          <option value="4">4 Stars</option>
          <option value="3">3 Stars</option>
          <option value="2">2 Stars</option>
          <option value="1">1 Star</option>
        </select>
      </div>

      {current.loading && current.testimonials.length === 0 ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="bg-white border border-border rounded-2xl p-6 space-y-4">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-9 w-full rounded-xl" />
            </div>
          ))}
        </div>
      ) : !current.loading && current.error && current.testimonials.length === 0 ? (
        <div className="bg-white border border-red-200 rounded-2xl p-8 text-center">
          <p className="text-sm text-red-700 mb-4">Couldn&apos;t load {activeTab} reviews: {current.error}</p>
          <Button size="sm" onClick={() => void current.refetch()}>
            Retry
          </Button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-border rounded-2xl p-12 text-center">
          <MessageSquareQuote className="w-10 h-10 text-text-muted/40 mx-auto mb-3" />
          <p className="text-text font-semibold mb-1">No matching reviews</p>
          <p className="text-sm text-text-muted">Try adjusting your filters or add a new review.</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="bg-white border border-border rounded-2xl p-6 flex flex-col justify-between shadow-xs hover:shadow-md transition-shadow"
            >
              <div>
                <div className="flex items-center gap-1 mb-3">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star
                      key={n}
                      className={`w-4 h-4 ${
                        n <= (item.rating ?? 5)
                          ? 'text-amber-400 fill-amber-400'
                          : 'text-gray-200'
                      }`}
                    />
                  ))}
                </div>
                <p className="text-sm text-text leading-relaxed mb-4">&ldquo;{item.text}&rdquo;</p>
                <div className="text-xs text-text-muted">
                  <span className="font-bold text-text text-sm block">{item.name}</span>
                  <span>
                    {[item.age ? `Age ${item.age}` : null, item.location]
                      .filter(Boolean)
                      .join(' · ') || 'Verified Customer'}
                  </span>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-border flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditing(item);
                    setModalOpen(true);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-border text-sm font-medium text-text hover:bg-primary/5 hover:border-primary/40 hover:text-primary transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  disabled={deletingId === item.id}
                  onClick={() => void handleDelete(item)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 text-sm font-medium text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {deletingId === item.id ? 'Deleting…' : 'Delete'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <TestimonialEditModal
          testimonial={editing}
          defaultProductId={activeTab}
          productName={activeTab === 'menoset' ? 'Menoset' : 'Prostanone'}
          onClose={() => setModalOpen(false)}
          onSaved={async (saved) => {
            setModalOpen(false);
            await current.refetch();
            flash(`Saved review by "${saved.name}" — live storefront updated.`);
          }}
        />
      )}
    </div>
  );
};

export default AdminReviewsPage;
