import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { useTestimonials } from '../../hooks/useTestimonials';
import Skeleton from '../skeleton-loaders/Skeleton';

const HomeTestimonialsSection: React.FC = () => {
  const { testimonials, loading, error, refetch } = useTestimonials('prostanone');

  return (
    <section className="py-24 bg-primary text-white overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center mb-12">
        <div className="flex items-center justify-center gap-3 mb-4">
          <h2 className="text-3xl font-bold">Trusted by Nigerian Men</h2>
        </div>

        <div className="flex justify-center gap-1 mb-2">
          {[1, 2, 3, 4, 5].map(i => <ShieldCheck key={i} className="text-accent" fill="currentColor" />)}
        </div>
        <p className="text-white/80">4.9/5 Average Rating based on 1,200+ reviews</p>
      </div>

      {loading && testimonials.length === 0 ? (
        <div className="flex overflow-x-auto pb-8 gap-6 px-4 no-scrollbar">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="shrink-0 w-80 md:w-96 bg-white/10 backdrop-blur-sm p-8 rounded-2xl border border-white/20 space-y-4">
              <Skeleton className="h-4 w-24 bg-white/20" />
              <Skeleton className="h-4 w-full bg-white/20" />
              <Skeleton className="h-4 w-5/6 bg-white/20" />
              <Skeleton className="h-4 w-32 bg-white/20 mt-4" />
            </div>
          ))}
        </div>
      ) : !loading && error && testimonials.length === 0 ? (
        <div className="text-center py-8 text-sm text-white/80">
          <p className="mb-3">Couldn&apos;t load reviews right now.</p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="text-accent font-semibold underline hover:text-white"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="flex overflow-x-auto pb-8 gap-6 px-4 no-scrollbar snap-x">
          {testimonials.map((t) => (
            <div key={t.id} className="relative shrink-0 w-80 md:w-96 bg-white/10 backdrop-blur-sm p-8 rounded-2xl border border-white/20 snap-center">
              <div className="flex gap-1 mb-4 text-accent">
                {[...Array(t.rating ?? 5)].map((_, i) => <span key={i}>★</span>)}
              </div>
              <p className="text-sm sm:base lg:text-lg italic mb-6">&ldquo;{t.text}&rdquo;</p>
              <div>
                <p className="font-bold">{t.name}</p>
                <p className="text-sm text-white/60">
                  {t.age ? `${t.age} years old` : ''}
                  {t.age && t.location ? ' • ' : ''}
                  {t.location ?? ''}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

export default HomeTestimonialsSection;
