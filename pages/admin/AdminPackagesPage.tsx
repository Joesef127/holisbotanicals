import React, { useState } from 'react';
import { PlusCircle, Pencil, Trash2, RefreshCw, Package, CheckCircle2 } from 'lucide-react';
import { useSeoMeta } from '../../hooks/useSeoMeta';
import { useAllPackages } from '../../hooks/usePackages';
import { useAuth } from '../../context/AuthContext';
import { useModal } from '../../context/ModalContext';
import { getSavingsLabel } from '../../lib/data';
import { API_BASE } from '../../lib/constants';
import { broadcastContentChange } from '../../utils/contentSync';
import type { ProductPackage } from '../../types';
import Button from '../../components/Button';
import Skeleton from '../../components/skeleton-loaders/Skeleton';
import PackageEditModal from '../../components/prostanone/PackageEditModal';

type ProductTab = 'prostanone' | 'menoset';

const AdminPackagesPage: React.FC = () => {
  useSeoMeta({
    title: 'Manage Packages | Admin',
    description: 'Restricted access.',
    url: '/admin/packages',
    noindex: true,
  });

  const { prostanone, menoset, loading, error, refetch } = useAllPackages();
  const { token } = useAuth();
  const { showConfirm, showAlert } = useModal();

  const [activeTab, setActiveTab] = useState<ProductTab>('prostanone');
  const [editingPkg, setEditingPkg] = useState<ProductPackage | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const list = activeTab === 'menoset' ? menoset : prostanone;

  const flash = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  const openAdd = () => {
    setEditingPkg(null);
    setModalOpen(true);
  };

  const openEdit = (pkg: ProductPackage) => {
    setEditingPkg(pkg);
    setModalOpen(true);
  };

  const handleDelete = async (pkg: ProductPackage) => {
    const confirmed = await showConfirm({
      title: 'Delete Package',
      message: `Delete "${pkg.name}" from ${activeTab === 'menoset' ? 'Menoset' : 'Prostanone'}? This cannot be undone.`,
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel',
      destructive: true,
    });
    if (!confirmed) return;

    setDeletingId(pkg.id);
    try {
      const res = await fetch(`${API_BASE}/api/packages/${activeTab}/${pkg.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        await showAlert({
          title: 'Delete Failed',
          message: data.error || 'Failed to delete package. Please try again.',
        });
        return;
      }
      broadcastContentChange({ resource: 'packages', productId: activeTab });
      await refetch(activeTab);
      flash(`Deleted "${pkg.name}" — live storefront updated.`);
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
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-text">Packages</h1>
          <p className="text-sm text-text-muted mt-1">
            Changes sync immediately to the live storefront and checkout pricing.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void refetch(activeTab)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-border bg-white text-sm font-medium text-text-muted hover:text-primary hover:border-primary/40 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <Button size="sm" onClick={openAdd} className="gap-2">
            <PlusCircle className="w-4 h-4" />
            Add Package
          </Button>
        </div>
      </div>

      {/* Product Tabs */}
      <div className="flex gap-2 border-b border-border mb-6">
        {(
          [
            { key: 'prostanone', label: 'Prostanone', count: prostanone.length },
            { key: 'menoset', label: 'Menoset', count: menoset.length },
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
            <Package className="w-4 h-4" />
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

      {loading && list.length === 0 ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="bg-white border border-border rounded-2xl p-6 space-y-4">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-8 w-1/3" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-10 w-full rounded-xl" />
            </div>
          ))}
        </div>
      ) : !loading && error && list.length === 0 ? (
        <div className="bg-white border border-red-200 rounded-2xl p-8 text-center">
          <p className="text-sm text-red-700 mb-4">Couldn&apos;t load {activeTab} packages: {error}</p>
          <Button size="sm" onClick={() => void refetch(activeTab)}>
            Retry
          </Button>
        </div>
      ) : list.length === 0 ? (
        <div className="bg-white border border-border rounded-2xl p-12 text-center">
          <Package className="w-10 h-10 text-text-muted/40 mx-auto mb-3" />
          <p className="text-text font-semibold mb-1">No {activeTab} packages yet</p>
          <p className="text-sm text-text-muted mb-5">Create your first package to display on the live storefront.</p>
          <Button size="sm" onClick={openAdd} className="gap-2">
            <PlusCircle className="w-4 h-4" />
            Add First Package
          </Button>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {list.map((pkg) => {
            const savingsLabel = getSavingsLabel(pkg);
            return (
              <div
                key={pkg.id}
                className="bg-white border border-border rounded-2xl p-6 flex flex-col justify-between shadow-xs hover:shadow-md transition-shadow"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <h3 className="text-lg font-bold text-text">{pkg.name}</h3>
                    {pkg.badge && (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-primary/10 text-primary shrink-0">
                        {pkg.badge}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-text-muted mb-4">
                    {pkg.description || `${pkg.containers} ${pkg.containers === 1 ? 'Pack' : 'Packs'}`}
                  </p>

                  <div className="flex items-baseline gap-2 mb-2">
                    <span className="text-2xl font-extrabold text-primary">
                      ₦{pkg.price.toLocaleString('en-NG')}
                    </span>
                    {pkg.originalPrice && pkg.originalPrice > pkg.price && (
                      <span className="text-sm text-text-muted line-through">
                        ₦{pkg.originalPrice.toLocaleString('en-NG')}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 mb-4">
                    {savingsLabel && (
                      <span className="text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                        {savingsLabel}
                      </span>
                    )}
                    <span className="text-[11px] font-medium bg-background text-text-muted border border-border px-2.5 py-0.5 rounded-full">
                      {pkg.containers} {activeTab === 'menoset' ? 'pack(s)' : 'box(es)'}
                    </span>
                  </div>

                  {pkg.deliveryText && (
                    <p className="text-xs text-text-muted mb-1">
                      <span className="font-semibold text-text">Delivery:</span> {pkg.deliveryText}
                    </p>
                  )}
                  {pkg.usageNote && (
                    <p className="text-xs text-text-muted">
                      <span className="font-semibold text-text">Note:</span> {pkg.usageNote}
                    </p>
                  )}
                </div>

                <div className="mt-6 pt-4 border-t border-border flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEdit(pkg)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-border text-sm font-medium text-text hover:bg-primary/5 hover:border-primary/40 hover:text-primary transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === pkg.id}
                    onClick={() => void handleDelete(pkg)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 text-sm font-medium text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {deletingId === pkg.id ? 'Deleting…' : 'Delete'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <PackageEditModal
          pkg={editingPkg}
          defaultProductId={activeTab}
          onClose={() => setModalOpen(false)}
          onSaved={async (saved) => {
            setModalOpen(false);
            await refetch(activeTab);
            flash(`Saved "${saved.name}" — live storefront updated.`);
          }}
          onDeleted={async () => {
            setModalOpen(false);
            await refetch(activeTab);
            flash('Package deleted — live storefront updated.');
          }}
        />
      )}
    </div>
  );
};

export default AdminPackagesPage;
