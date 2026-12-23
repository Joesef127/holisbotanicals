import { useState, useMemo, useEffect } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { API_BASE } from '../lib/constants.ts';
import type { ProductPackage } from '../types';
import { calcDeliveryFee } from '../utils/delivery';
import { useApp } from '../context/AppContext';
import { useModal } from '../context/ModalContext';
import { loadKorapay } from '../lib/korapay';

declare global {
  interface Window {
    Korapay: any;
  }
}

export interface FormState {
  firstName: string;
  lastName: string;
  phone: string;
  altPhone: string;
  email: string;
  packageId: string;
  state: string;
  address: string;
}

export const INITIAL_FORM: FormState = {
  firstName: '',
  lastName: '',
  phone: '',
  altPhone: '',
  email: '',
  packageId: '',
  state: 'Lagos',
  address: '',
};

export interface UseFinalCTAFormOptions {
  packagesLoading?: boolean;
  onRefetchPackages?: () => Promise<void> | void;
}

const INPUT_BASE =
  'w-full px-4 py-3 rounded-xl border text-sm focus:outline-none focus:ring-2 transition-colors';

function pickDefaultPackage(packages: ProductPackage[]): ProductPackage | null {
  if (packages.length === 0) return null;
  return packages.find(p => p.badge === 'RECOMMENDED') ?? packages[0];
}

export function useFinalCTAForm(
  packages: ProductPackage[] = [],
  options?: UseFinalCTAFormOptions,
) {
  const navigate = useNavigate();
  const { paymentMethod, setPaymentMethod, gatewayChoice, setGatewayChoice } = useApp();
  const { showAlert } = useModal();
  const [form, setForm] = useState<FormState>(() => ({
    ...INITIAL_FORM,
    packageId: pickDefaultPackage(packages)?.id ?? '',
  }));
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof FormState, string>>>({});

  // Keep selected packageId in sync when live packages load or when a package is deleted/renamed
  useEffect(() => {
    if (packages.length === 0) return;
    if (!packages.some(p => p.id === form.packageId)) {
      const next = pickDefaultPackage(packages);
      if (next) {
        setForm(prev => ({ ...prev, packageId: next.id }));
      }
    }
  }, [packages, form.packageId]);

  const selectedPkg = useMemo<ProductPackage | null>(
    () => packages.find(p => p.id === form.packageId) ?? packages[0] ?? null,
    [packages, form.packageId],
  );

  const deliveryFee = useMemo(
    () =>
      selectedPkg
        ? calcDeliveryFee(form.state, form.address, selectedPkg.containers)
        : 0,
    [form.state, form.address, selectedPkg],
  );
  const total = selectedPkg ? selectedPkg.price + deliveryFee : 0;

  const inputClass = (field: keyof FormState) =>
    fieldErrors[field]
      ? `${INPUT_BASE} border-red-400 bg-red-50 focus:ring-red-200`
      : `${INPUT_BASE} border-gray-200 bg-gray-50 focus:bg-white focus:ring-primary/30 focus:border-primary`;

  const deliveryLabel =
    deliveryFee === 0
      ? 'FREE delivery in your area!'
      : `Delivery fee: ₦${deliveryFee.toLocaleString()} (2–5 working days)`;

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = e.target;
    setForm(prev => ({ ...prev, [name]: value }));
    setFieldErrors(prev => ({ ...prev, [name]: undefined }));
  };

  const validatePhone = (phone: string) =>
    /^(\+234|0)[789][01]\d{8}$/.test(phone.replace(/[\s-]/g, ''));

  const validate = (): boolean => {
    const errs: Partial<Record<keyof FormState, string>> = {};
    if (form.firstName.trim().length < 2) errs.firstName = 'Enter your first name';
    if (form.lastName.trim().length < 2) errs.lastName = 'Enter your last name';
    if (!validatePhone(form.phone)) errs.phone = 'Enter a valid Nigerian number (e.g. 08012345678)';
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errs.email = 'Enter a valid email address';
    if (form.address.trim().length < 10) errs.address = 'Enter a more detailed delivery address';
    setFieldErrors(errs);
    if (!paymentMethod) {
      showAlert({ title: 'Payment method required', message: 'Please select a payment method before placing your order.' });
      return false;
    }
    if (paymentMethod === 'online' && !gatewayChoice) {
      showAlert({ title: 'Payment gateway required', message: 'Please select a payment gateway to continue.' });
      return false;
    }
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPkg || options?.packagesLoading) {
      showAlert({
        title: 'Prices loading',
        message: 'Please wait for the latest package prices to finish loading before placing your order.',
      });
      return;
    }
    if (!validate() || loading) return;
    setLoading(true);

    const fullName = `${form.firstName.trim()} ${form.lastName.trim()}`;
    const method: 'cod' | 'payaza' | 'korapay' =
      paymentMethod === 'online' ? (gatewayChoice === 'payaza' ? 'payaza' : 'korapay') : 'cod';

    try {
      // Create the order once, server-side. The server computes the authoritative total
      // and rejects with 409 PRICE_CHANGED if expectedTotal no longer matches live DB prices.
      const res = await fetch(`${API_BASE}/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'cta',
          items: [{ packageId: selectedPkg.id, quantity: 1 }],
          expectedTotal: total,
          name: fullName,
          email: form.email.trim().toLowerCase(),
          phone: form.phone.trim(),
          altPhone: form.altPhone.trim(),
          address: form.address.trim(),
          city: '',
          state: form.state,
          paymentMethod: method,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        if (res.status === 409 && err?.code === 'PRICE_CHANGED') {
          await options?.onRefetchPackages?.();
          showAlert({
            title: 'Price Updated',
            message: `Prices were just updated (new total: ₦${Number(err.totalAmount).toLocaleString('en-NG')}). Please review the updated total and submit again.`,
          });
          setLoading(false);
          return;
        }
        throw new Error(err?.error ?? `Order failed (${res.status})`);
      }
      const order = (await res.json()) as { orderId: string; paymentReference: string; totalAmount: number };

      if (method === 'cod') {
        navigate('/thank-you', { state: { paymentMethod: 'cod', phone: form.phone.trim() } });
        return;
      }

      const email = form.email.trim().toLowerCase() || 'sales@holisbotanicals.com';

      if (method === 'payaza') {
        const [firstName, ...rest] = fullName.split(' ');
        const lastName = rest.join(' ') || firstName;
        const redirectUrl = `${window.location.origin}/thank-you?paymentMethod=online&gateway=payaza&reference=${encodeURIComponent(order.paymentReference)}`;

        window.location.href =
          `https://business.payaza.africa/payment-page` +
          `?merchant_key=${encodeURIComponent(import.meta.env.VITE_PAYAZA_PUBLIC_KEY)}` +
          `&connection_mode=Live` +
          `&checkout_amount=${encodeURIComponent(order.totalAmount)}` +
          `&currency_code=NGN` +
          `&email_address=${encodeURIComponent(email)}` +
          `&first_name=${encodeURIComponent(firstName)}` +
          `&last_name=${encodeURIComponent(lastName)}` +
          `&phone_number=${encodeURIComponent(form.phone.trim())}` +
          `&transaction_reference=${encodeURIComponent(order.paymentReference)}` +
          `&redirect_url=${encodeURIComponent(redirectUrl)}`;
        return;
      }

      const korapayPublicKey = import.meta.env.VITE_KORAPAY_PUBLIC_KEY;
      try {
        await loadKorapay();
      } catch {
        /* handled below */
      }
      if (!window.Korapay || !korapayPublicKey) {
        showAlert({ title: 'Payment unavailable', message: 'Online payment is temporarily unavailable. Please try again later.' });
        setLoading(false);
        return;
      }
      window.Korapay.initialize({
        key: korapayPublicKey,
        amount: order.totalAmount,
        currency: 'NGN',
        reference: order.paymentReference,
        customer: { name: fullName, email },
        notification_url: `${API_BASE || window.location.origin}/api/payments/webhooks/korapay`,
        onClose: () => setLoading(false),
        onSuccess: async () => {
          const ref = encodeURIComponent(order.paymentReference);
          try {
            const vr = await fetch(`${API_BASE}/api/payments/verify-korapay`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ reference: order.paymentReference }),
            });
            const data = await vr.json().catch(() => ({}));
            if (vr.ok && data.status === 'success') {
              navigate('/thank-you', { state: { paymentMethod: 'online' } });
            } else {
              const status = data.status === 'failed' || data.status === 'pending' ? data.status : 'error';
              navigate(`/payment-status?status=${status}&gateway=korapay&reference=${ref}`);
            }
          } catch (err) {
            console.error('[useFinalCTAForm] Verification failed:', err);
            navigate(`/payment-status?status=error&gateway=korapay&reference=${ref}`);
          }
        },
        onFailed: (_data: unknown) => {
          showAlert({ title: 'Payment failed', message: 'Payment failed. Please try again.' });
          setLoading(false);
        },
      });
    } catch (error) {
      console.error('[useFinalCTAForm] Order error:', error);
      showAlert({ title: 'Could not place order', message: error instanceof Error ? error.message : 'Something went wrong. Please try again.' });
      setLoading(false);
    }
  };
  return {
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
  };
}
