import React from 'react';
import { motion } from 'framer-motion';
import { Star, CheckCircle2 } from 'lucide-react';
import FadeIn from '../ui/FadeIn';
import { SectionHeader } from '../prostanone/shared';
import { useTestimonials } from '../../hooks/useTestimonials';
import Skeleton from '../skeleton-loaders/Skeleton';

export const MenosetSocialProof: React.FC = () => {
  const { testimonials, loading, error, refetch } = useTestimonials('menoset');

  return (
    <section className="py-24 bg-tertiary relative overflow-hidden">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 relative z-10">
        {/* Header Block */}
        <div className="mx-auto max-w-3xl text-center mb-16">
          <FadeIn>
            <SectionHeader
              eyebrow="Community Voice"
              title="Real Women. Real Experiences."
              subtitle="Everyday wellness, thoughtfully supported. Honest reflections from women who made Menoset part of their daily life."
            />
          </FadeIn>
        </div>

        {/* Testimonials Modern Grid */}
        {loading && testimonials.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="rounded-3xl border border-gray-100 bg-surface p-7 sm:p-8 shadow-sm space-y-4">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
                <div className="pt-4 border-t border-gray-100">
                  <Skeleton className="h-4 w-28 mb-2" />
                  <Skeleton className="h-3 w-20" />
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
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {testimonials.map((item, idx) => (
              <motion.div
                key={item.id ?? idx}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: idx * 0.08 }}
                whileHover={{ y: -5, transition: { duration: 0.2 } }}
                className="relative rounded-3xl border border-gray-100 bg-surface p-7 sm:p-8 shadow-sm hover:border-primary/35 hover:shadow-lg transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-1 text-accent">
                      {[...Array(item.rating || 5)].map((_, i) => (
                        <Star key={i} className="h-4 w-4 fill-current" />
                      ))}
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-green-600 bg-green-50/10 px-2.5 py-1 rounded-full">
                      <CheckCircle2 className="h-3 w-3" /> Verified Buyer
                    </span>
                  </div>

                  <p className="text-sm sm:text-base text-text-muted leading-relaxed italic font-normal">
                    &ldquo;{item.text}&rdquo;
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-gray-100 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-primary block text-sm">
                      {item.name}
                    </span>
                    <span className="text-text-muted font-medium">
                      {[
                        item.age ? `Age ${item.age}` : null,
                        item.location
                          ? item.location.toLowerCase().includes('nigeria')
                            ? item.location
                            : `${item.location}, Nigeria`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Verified Customer'}
                    </span>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

export default MenosetSocialProof;
