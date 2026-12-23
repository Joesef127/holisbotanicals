import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ShieldCheck, Star, MessageSquareQuote } from 'lucide-react';
import { useSeoMeta } from '../hooks/useSeoMeta';
import { PAGE_URLS, SITE_CONFIG } from '../lib/seo';
import { useTestimonials } from '../hooks/useTestimonials';
import ProstanoneComplianceNotice from '../components/prostanone/ProstanoneComplianceNotice';
import MenosetComplianceNotice from '../components/menoset/MenosetComplianceNotice';
import Skeleton from '../components/skeleton-loaders/Skeleton';

type ProductTab = 'prostanone' | 'menoset';

const Reviews: React.FC = () => {
  useSeoMeta({
    title: 'Customer Reviews - Prostanone & Menoset | Holis Botanicals',
    description:
      'Read real customer reviews and testimonials for Prostanone and Menoset. See how our natural herbal supplements have helped thousands improve their wellness.',
    keywords: [
      'Holis Botanicals reviews',
      'Prostanone reviews',
      'Menoset reviews',
      'customer testimonials',
      'herbal supplement reviews',
    ],
    url: PAGE_URLS.reviews,
    image: SITE_CONFIG.defaultImage,
    imageAlt: 'Holis Botanicals Customer Reviews',
    type: 'website',
  });

  const [searchParams, setSearchParams] = useSearchParams();
  const initialProduct: ProductTab =
    searchParams.get('product') === 'menoset' ? 'menoset' : 'prostanone';
  const [activeTab, setActiveTab] = useState<ProductTab>(initialProduct);

  const prostanone = useTestimonials('prostanone');
  const menoset = useTestimonials('menoset');

  const current = activeTab === 'prostanone' ? prostanone : menoset;
  const activeLabel = activeTab === 'prostanone' ? 'Prostanone' : 'Menoset';

  const handleTabChange = (tab: ProductTab) => {
    setActiveTab(tab);
    const next = new URLSearchParams(searchParams);
    if (tab === 'menoset') {
      next.set('product', 'menoset');
    } else {
      next.delete('product');
    }
    setSearchParams(next, { replace: true });
  };

  return (
    <div className="pt-20 bg-background min-h-screen">
      <section className="bg-primary text-white py-20 pb-24 text-center">
        <div className="max-w-4xl mx-auto px-4">
          <h1 className="text-4xl font-bold mb-4">Real Customers. Real Results.</h1>
          <p className="text-lg sm:text-xl text-white/80">
            See how Prostanone and Menoset have helped thousands of Nigerians feel their best every day.
          </p>
        </div>
      </section>

      {/* Floating sticky product switcher */}
      <div className="sticky top-20 z-30 flex justify-center -mt-7 px-4 pointer-events-none">
        <div
          role="tablist"
          aria-label="Filter reviews by product"
          className="pointer-events-auto inline-flex items-center gap-1 p-1.5 rounded-full bg-white border border-border shadow-lg"
        >
          {(
            [
              { id: 'prostanone', label: 'Prostanone', count: prostanone.testimonials.length },
              { id: 'menoset', label: 'Menoset', count: menoset.testimonials.length },
            ] as const
          ).map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleTabChange(tab.id)}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-primary text-white shadow-sm'
                    : 'text-text-muted hover:text-primary hover:bg-primary/5'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count > 0 && (
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-background text-text-muted'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <section className="py-16 sm:py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {current.loading && current.testimonials.length === 0 ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="bg-white p-8 rounded-2xl border border-border shadow-sm space-y-4"
              >
                <Skeleton className="h-4 w-28 rounded-full" />
                <div className="space-y-2">
                  <Skeleton className="h-4 w-full rounded" />
                  <Skeleton className="h-4 w-5/6 rounded" />
                  <Skeleton className="h-4 w-2/3 rounded" />
                </div>
                <div className="flex items-center gap-3 pt-2">
                  <Skeleton className="w-10 h-10 rounded-full shrink-0" />
                  <div className="space-y-1.5 flex-1">
                    <Skeleton className="h-3.5 w-24 rounded" />
                    <Skeleton className="h-3 w-36 rounded" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : !current.loading && current.error && current.testimonials.length === 0 ? (
          <div className="max-w-md mx-auto text-center bg-white border border-red-200 rounded-2xl p-8 shadow-sm">
            <p className="text-sm text-gray-700 mb-4">
              Couldn&apos;t load {activeLabel} reviews right now. Please try again.
            </p>
            <button
              type="button"
              onClick={() => void current.refetch()}
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : current.testimonials.length === 0 ? (
          <div className="max-w-md mx-auto text-center bg-white border border-border rounded-2xl p-10 shadow-sm">
            <MessageSquareQuote className="w-10 h-10 text-text-muted/40 mx-auto mb-3" />
            <p className="text-base font-semibold text-text mb-1">
              No {activeLabel} reviews yet
            </p>
            <p className="text-sm text-text-muted">
              Verified customer stories for {activeLabel} will appear here soon.
            </p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {current.testimonials.map((t) => (
              <div
                key={t.id}
                className="relative bg-white p-8 rounded-2xl border border-border shadow-sm hover:shadow-lg transition-shadow"
              >
                <div className="flex gap-1 mb-4 text-accent">
                  {[...Array(t.rating ?? 5)].map((_, i) => (
                    <Star key={i} size={16} fill="currentColor" />
                  ))}
                </div>
                <p className="text-text leading-relaxed mb-6 italic">&ldquo;{t.text}&rdquo;</p>
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 bg-gray-200 rounded-full flex items-center justify-center font-bold text-gray-500">
                    {t.name[0]}
                  </div>
                  <div>
                    <p className="font-bold text-primary">{t.name}</p>
                    <p className="text-xs text-text-muted flex items-center gap-1">
                      <ShieldCheck size={12} className="text-green-500" />
                      Verified Purchase{t.location ? ` • ${t.location}` : ''}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {activeTab === 'prostanone' ? (
        <ProstanoneComplianceNotice />
      ) : (
        <MenosetComplianceNotice />
      )}
    </div>
  );
};

export default Reviews;
