import React from 'react';
import { ShieldCheck, Star } from 'lucide-react';
import { useSeoMeta } from '../hooks/useSeoMeta';
import { PAGE_URLS, SITE_CONFIG } from '../lib/seo';
import { useTestimonials } from '../hooks/useTestimonials';
import ProstanoneComplianceNotice from '../components/prostanone/ProstanoneComplianceNotice';
import ReviewsSkeleton from '../components/skeleton-loaders/reviews/ReviewsSkeleton';

const Reviews: React.FC = () => {
  useSeoMeta({
    title: "Customer Reviews - Prostanone Prostate Supplement",
    description: "Read real customer reviews and testimonials about Prostanone. See how our natural prostate health supplement has helped thousands improve their wellness.",
    keywords: [
      "Prostanone reviews",
      "customer testimonials",
      "prostate supplement reviews",
      "user feedback",
      "Prostanone results",
    ],
    url: PAGE_URLS.reviews,
    image: SITE_CONFIG.defaultImage,
    imageAlt: "Prostanone Customer Reviews",
    type: "website",
  });

  const { testimonials, loading, error, refetch } = useTestimonials('prostanone');

  if (loading && testimonials.length === 0) return <ReviewsSkeleton />;

  return (
    <div className="pt-20 bg-background min-h-screen">
      <section className="bg-primary text-white py-20 text-center">
        <div className="max-w-4xl mx-auto px-4">
          <h1 className="text-4xl font-bold mb-4">Real Men. Real Results.</h1>
          <p className="text-xl text-white/80">
            See how Prostanone has helped thousands of Nigerian men reclaim their nights.
          </p>
        </div>
      </section>

      <section className="py-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {!loading && error && testimonials.length === 0 ? (
          <div className="max-w-md mx-auto text-center bg-white border border-red-200 rounded-2xl p-8 shadow-sm">
            <p className="text-sm text-gray-700 mb-4">
              Couldn&apos;t load customer reviews right now. Please try again.
            </p>
            <button
              type="button"
              onClick={() => void refetch()}
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors"
            >
              Retry
            </button>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {testimonials.map((t) => (
              <div
                key={t.id}
                className="relative bg-white p-8 rounded-2xl shadow-sm hover:shadow-lg transition-shadow"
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

      <ProstanoneComplianceNotice />
    </div>
  );
};

export default Reviews;
