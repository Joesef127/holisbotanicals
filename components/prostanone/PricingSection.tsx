import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { usePackages } from '../../hooks/usePackages';
import { getSavingsLabel } from '../../lib/data';
import Button from '../Button';
import Skeleton from '../skeleton-loaders/Skeleton';
import { FadeIn, SectionHeader, CheckItem } from './shared';

const PricingSection: React.FC = () => {
  const { addToCart } = useApp();
  const navigate = useNavigate();
  const { packages, loading, error, refetch } = usePackages('prostanone');

  const handleOrder = (packageId: string) => {
    addToCart(packageId, 1);
    navigate('/summary');
  };

  return (
    <section className="py-24 bg-background" id="pricing">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <FadeIn>
          <div className="flex items-start justify-between gap-4">
            <SectionHeader
              eyebrow="Choose Your Package"
              title="Start Your Healing Journey Today"
              subtitle="Best results seen after 2 months of consistent use. Bigger packs mean bigger savings."
            />
          </div>
        </FadeIn>

        {loading && packages.length === 0 ? (
          <div className="flex overflow-x-auto lg:overflow-visible pb-6 pt-2 -mx-4 px-4 sm:mx-0 sm:px-0 sm:pb-0 sm:pt-0 sm:grid sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-3 md:gap-6 mb-10">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="w-[82vw] max-w-[320px] shrink-0 sm:w-auto sm:max-w-none sm:shrink flex flex-col rounded-3xl overflow-hidden border-2 border-gray-200 bg-white p-7 shadow-sm"
              >
                <Skeleton className="h-6 w-2/3 mb-2" />
                <Skeleton className="h-3.5 w-1/2 mb-5" />
                <div className="flex items-center gap-2 mb-3">
                  <Skeleton className="h-8 w-28" />
                  <span className="text-xs text-text-muted animate-pulse">Loading price…</span>
                </div>
                <Skeleton className="h-5 w-24 rounded-full mb-5" />
                <div className="space-y-2.5 mb-6 grow">
                  <Skeleton className="h-3.5 w-full" />
                  <Skeleton className="h-3.5 w-5/6" />
                  <Skeleton className="h-3.5 w-4/5" />
                </div>
                <Button fullWidth variant="outline" size="md" disabled>
                  Loading price…
                </Button>
              </div>
            ))}
          </div>
        ) : !loading && error && packages.length === 0 ? (
          <div className="max-w-md mx-auto text-center bg-white border border-red-200 rounded-2xl p-8 mb-10 shadow-sm">
            <p className="text-sm text-gray-700 mb-4">
              Couldn&apos;t load the latest package prices right now. Please try again.
            </p>
            <Button size="md" onClick={() => void refetch()}>
              Retry Loading Prices
            </Button>
          </div>
        ) : (
          <div className="flex overflow-x-auto lg:overflow-visible pb-6 pt-2 -mx-4 px-4 sm:mx-0 sm:px-0 sm:pb-0 sm:pt-0 sm:grid sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-3 md:gap-6 mb-10 snap-x snap-mandatory no-scrollbar">
            {packages.map((pkg, i) => {
              const isBest = !!pkg.badge;
              const savingsLabel = getSavingsLabel(pkg);

              return (
                <FadeIn
                  key={pkg.id}
                  delay={i * 0.1}
                  margin="0px"
                  className="w-[82vw] max-w-[320px] shrink-0 snap-center sm:w-auto sm:max-w-none sm:shrink flex flex-col"
                >
                  <div
                    className={`relative flex flex-col rounded-3xl overflow-hidden border-2 shadow-sm hover:shadow-xl transition-shadow h-full
                      ${isBest ? 'border-primary' : 'border-gray-200 bg-white'}`}
                  >
                    {isBest && (
                      <div className="bg-primary text-white text-xs font-bold tracking-widest uppercase text-center py-2.5">
                        {pkg.badge}
                      </div>
                    )}

                    <div className="flex flex-col grow bg-white p-7">
                      <h3 className="text-xl font-bold text-secondary mb-1">{pkg.name}</h3>
                      {pkg.subtitle?.trim() && (
                        <p className="text-xs font-semibold text-primary mb-1">{pkg.subtitle.trim()}</p>
                      )}
                      <p className="text-text-muted text-xs mb-3">
                        {pkg.description?.trim() || `${pkg.containers} Pack${pkg.containers > 1 ? 's' : ''} · ${pkg.containers * 20} Days Supply`}
                      </p>

                      {/* Price */}
                      <div className="flex items-baseline gap-2 mb-2">
                        <span className="text-3xl font-bold text-primary">
                          ₦{pkg.price.toLocaleString()}
                        </span>

                        {pkg.originalPrice && pkg.originalPrice > pkg.price && (
                          <span className="text-base text-text-light line-through">
                            ₦{pkg.originalPrice.toLocaleString()}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mb-4">
                        {savingsLabel ? (
                          <span className="inline-block bg-success/10 text-success text-xs px-2.5 py-1 rounded-full w-fit">
                            {savingsLabel}
                          </span>
                        ) : (
                          <span className="text-xs text-text-muted">Standard Rate</span>
                        )}
                        <span className="inline-block bg-amber-50 text-amber-700 border border-amber-200 text-xs px-2.5 py-1 rounded-full w-fit font-medium">
                          Pay on Delivery Available
                        </span>
                      </div>

                      {/* Feature list */}
                      <ul className="space-y-2 mt-2 mb-6 grow">
                        {[
                          `${pkg.containers} Box${pkg.containers > 1 ? 'es' : ''} · ${pkg.containers * 60} Tablets`,
                          `${pkg.deliveryText?.trim() || 'Free delivery within Lagos (except Badagry & Epe)'}`,
                          `${pkg.usageNote?.trim() || ''}`,
                        ]
                          .filter(Boolean)
                          .map(item => (
                            <CheckItem key={item} text={item as string} />
                          ))}
                      </ul>

                      <Button
                        fullWidth
                        variant={isBest ? 'primary' : 'outline'}
                        size="md"
                        disabled={loading}
                        onClick={() => handleOrder(pkg.id)}
                      >
                        {loading ? 'Updating price…' : <>Order Now <ArrowRight size={16} className="ml-1.5" /></>}
                      </Button>
                    </div>
                  </div>
                </FadeIn>
              );
            })}
          </div>
        )}

        {/* Trust footnotes */}
        <FadeIn className="flex flex-wrap justify-center gap-x-6 gap-y-2">
          {[
            '✔ NAFDAC Certified',
            '✔ 100% Natural Herbal Formula',
            '✔ Pay on Delivery Available',
            '✔ Pay via Bank Transfer or Card',
            '✔ Nationwide Delivery Available',
            '✔ Secure Checkout',
          ].map(item => (
            <span key={item} className="text-xs text-text-muted font-medium">{item}</span>
          ))}
        </FadeIn>
      </div>
    </section>
  );
};

export default PricingSection;
