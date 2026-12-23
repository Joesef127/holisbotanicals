import React from 'react';
import { FadeIn, SectionHeader, StarRating } from './shared';
import { useTestimonials } from '../../hooks/useTestimonials';
import Skeleton from '../skeleton-loaders/Skeleton';

const TestimonialsSection: React.FC = () => {
  const { testimonials, loading, error, refetch } = useTestimonials('prostanone');

  return (
    <section className="py-24 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <FadeIn>
          <div className="flex items-start justify-between gap-4 mb-10">
            <SectionHeader
              eyebrow="Real Results"
              title="What Nigerian Men Are Saying"
              subtitle="Unsolicited reviews from real customers across Nigeria"
            />
          </div>
        </FadeIn>

        {loading && testimonials.length === 0 ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="bg-background rounded-2xl border border-gray-100 p-6 shadow-sm space-y-4">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
                <div className="flex items-center gap-3 pt-4 border-t border-gray-100">
                  <Skeleton className="w-9 h-9 rounded-full" />
                  <Skeleton className="h-4 w-28" />
                </div>
              </div>
            ))}
          </div>
        ) : !loading && error && testimonials.length === 0 ? (
          <div className="text-center py-8 text-sm text-text-muted">
            <p className="mb-3">Couldn&apos;t load customer reviews right now.</p>
            <button
              type="button"
              onClick={() => void refetch()}
              className="text-primary font-semibold underline hover:text-primary/80"
            >
              Retry
            </button>
          </div>
        ) : (
          <div className="columns-1 sm:columns-2 lg:columns-3 gap-5 space-y-5">
            {testimonials.map((t, i) => (
              <FadeIn key={t.id} delay={(i % 3) * 0.09} className="break-inside-avoid">
                <div className="relative bg-background rounded-2xl border border-gray-100 p-6 shadow-sm">
                  <StarRating rating={t.rating} />
                  <p className="text-sm leading-relaxed text-text mt-3 mb-4">&ldquo;{t.text}&rdquo;</p>
                  <div className="flex items-center gap-3 pt-4 border-t border-gray-100">
                    <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-sm shrink-0">
                      {t.name.charAt(0)}
                    </div>
                    <div>
                      <p className="font-semibold text-sm text-secondary">{t.name}</p>
                      {(t.age || t.location) && (
                        <p className="text-xs text-text-muted">
                          {[t.age ? `Age ${t.age}` : null, t.location].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </FadeIn>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

export default TestimonialsSection;
