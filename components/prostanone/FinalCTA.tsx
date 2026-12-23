import React from 'react';
import { Loader2, CreditCard } from 'lucide-react';
import { NAFDAC_REG_NO } from '../../lib/constants.ts';
import { STATE_DELIVERY_ZONES } from '../../utils/delivery.ts';
import CustomDropdown from '../ui/CustomDropdown.tsx';
import { useFinalCTAForm } from '../../hooks/useFinalCTAForm.ts';
import { usePackages } from '../../hooks/usePackages.ts';
import FormField from './FormField.tsx';
import OrderSummaryBox from './OrderSummaryBox.tsx';
import PaymentSelector from './PaymentSelector.tsx';
import CTAHero from './CTAHero.tsx';

const FinalCTA: React.FC = () => {
  const { packages, loading: packagesLoading, error: packagesError, refetch } = usePackages('prostanone');
  const {
    form,
    fieldErrors,
    loading,
    paymentMethod,
    setPaymentMethod,
    gatewayChoice,
    setGatewayChoice,
    selectedPkg,
    deliveryFee,
    total,
    deliveryLabel,
    handleChange,
    handleSubmit,
    inputClass,
  } = useFinalCTAForm(packages, { packagesLoading, onRefetchPackages: refetch });

  return (
    <section
      id="order"
      className="py-20 bg-linear-to-br from-secondary via-primary to-[#3d0f2b] relative overflow-hidden"
    >
      <div
        aria-hidden
        className="absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)',
          backgroundSize: '32px 32px',
        }}
      />

      <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6">
        <CTAHero />

        <div id="order-form" className="bg-white rounded-3xl overflow-hidden">
          <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <FormField label="First Name" controlId="firstName" required error={fieldErrors.firstName}>
                <input
                  id="firstName"
                  name="firstName"
                  value={form.firstName}
                  onChange={handleChange}
                  type="text"
                  className={inputClass('firstName')}
                  placeholder="John"
                />
              </FormField>
              <FormField label="Last Name" controlId="lastName" required error={fieldErrors.lastName}>
                <input
                  id="lastName"
                  name="lastName"
                  value={form.lastName}
                  onChange={handleChange}
                  type="text"
                  className={inputClass('lastName')}
                  placeholder="Doe"
                />
              </FormField>
            </div>

            <FormField label="Phone Number" controlId="phone" required error={fieldErrors.phone}>
              <input
                id="phone"
                name="phone"
                value={form.phone}
                onChange={handleChange}
                type="tel"
                inputMode="numeric"
                className={inputClass('phone')}
                placeholder="e.g. 08012345678"
              />
            </FormField>

            <FormField label="Alternative / WhatsApp Number" controlId="altPhone">
              <input
                id="altPhone"
                name="altPhone"
                value={form.altPhone}
                onChange={handleChange}
                type="tel"
                inputMode="numeric"
                className={inputClass('altPhone')}
                placeholder="Optional"
              />
            </FormField>

            <FormField label="Email Address" controlId="email">
              <input
                id="email"
                name="email"
                value={form.email}
                onChange={handleChange}
                type="email"
                className={inputClass('email')}
                placeholder="Optional - for order confirmation"
              />
            </FormField>

            <FormField label="Choose Your Order Quantity" controlId="packageId" required>
              {packagesLoading && packages.length === 0 ? (
                <div className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-gray-50 text-sm text-gray-400 animate-pulse">
                  Loading packages &amp; live prices…
                </div>
              ) : !packagesLoading && packagesError && packages.length === 0 ? (
                <div className="w-full px-4 py-3 rounded-xl border border-red-200 bg-red-50 text-sm text-red-700 flex items-center justify-between gap-3">
                  <span>Couldn&apos;t load latest package prices.</span>
                  <button
                    type="button"
                    onClick={() => void refetch()}
                    className="font-semibold underline hover:text-red-900 shrink-0"
                  >
                    Retry
                  </button>
                </div>
              ) : (
                <CustomDropdown
                  id="packageId"
                  value={form.packageId}
                  onChange={(v) => handleChange({ target: { name: 'packageId', value: v } } as React.ChangeEvent<HTMLSelectElement>)}
                  options={packages.map(p => ({
                    value: p.id,
                    label: `${p.name} - ₦${p.price.toLocaleString()} (${p.description})`,
                  }))}
                />
              )}
            </FormField>

            <FormField label="Your State" controlId="state" required>
              <CustomDropdown
                id="state"
                value={form.state}
                onChange={(v) => handleChange({ target: { name: 'state', value: v } } as React.ChangeEvent<HTMLSelectElement>)}
                groups={STATE_DELIVERY_ZONES}
              />
            </FormField>

            <FormField label="Exact Delivery Address" controlId="address" required error={fieldErrors.address}>
              <textarea
                id="address"
                name="address"
                value={form.address}
                onChange={handleChange}
                rows={3}
                className={inputClass('address')}
                placeholder="House No., Street, Area, City / LGA"
              />
            </FormField>

            <OrderSummaryBox
              pkg={selectedPkg}
              deliveryFee={deliveryFee}
              total={total}
              deliveryLabel={deliveryLabel}
              loading={packagesLoading && packages.length === 0}
            />

            <PaymentSelector
              paymentMethod={paymentMethod}
              setPaymentMethod={setPaymentMethod}
              gatewayChoice={gatewayChoice}
              setGatewayChoice={setGatewayChoice}
            />

            <button
              type="submit"
              disabled={loading || packagesLoading || !selectedPkg || !paymentMethod || (paymentMethod === 'online' && !gatewayChoice)}
              className="w-full bg-primary hover:bg-primary/90 disabled:opacity-50 text-white font-extrabold text-lg py-4 rounded-2xl transition-colors shadow-lg shadow-primary/25 flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <Loader2 size={20} className="animate-spin" />{' '}
                  {paymentMethod === 'online' ? 'Processing...' : 'Submitting...'}
                </>
              ) : packagesLoading ? (
                <>
                  <Loader2 size={20} className="animate-spin" /> Loading prices…
                </>
              ) : paymentMethod === 'online' ? (
                <>
                  <CreditCard size={18} />
                  {gatewayChoice === 'korapay'
                    ? 'Pay with Korapay'
                    : gatewayChoice === 'payaza'
                      ? 'Pay with Payaza'
                      : 'Select Payment Gateway'}
                </>
              ) : (
                'Place Order, Pay on Delivery'
              )}
            </button>

            <p className="text-center text-xs text-gray-400">
              NAFDAC Reg. No. {NAFDAC_REG_NO}. Nationwide Delivery Available
            </p>
          </form>
        </div>
      </div>
    </section>
  );
};

export default FinalCTA;
