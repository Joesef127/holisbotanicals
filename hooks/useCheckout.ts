import { useState, useMemo } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { API_BASE } from '../lib/constants';
import { calcDeliveryFee } from '../utils/delivery';
import { useModal } from '../context/ModalContext';
import { useAllPackages } from './usePackages';
import { loadKorapay } from '../lib/korapay';

declare global {
  interface Window {
    Korapay: any;
  }
}

export interface CheckoutFormData {
  name: string;
  email: string;
  phone: string;
  altPhone: string;
  address: string;
  notes: string;
  city: string;
  state: string;
}

const INITIAL_FORM: CheckoutFormData = {
  name: '',
  email: '',
  phone: '',
  altPhone: '',
  address: '',
  notes: '',
  city: '',
  state: 'Lagos',
};

const validateEmail = (email: string): boolean => {
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,15}$/;
  if (!emailRegex.test(email)) return false;
  const [local, domain] = email.split('@');
  if (local.length < 3 || domain.length < 4 || !domain.includes('.')) return false;
  if (/(\w)\1{4,}/.test(local)) return false;
  return true;
};

const validatePhone = (phone: string): boolean => {
  const clean = phone.replace(/[\s-]/g, '');
  return /^(\+234|0)[789][01]\d{8}$/.test(clean);
};

export function useCheckout() {
  const { cart, paymentMethod, setPaymentMethod, gatewayChoice, setGatewayChoice } = useApp();
  const navigate = useNavigate();
  const { showAlert } = useModal();
  const {
    packages: allPackages,
    loading: packagesLoading,
    error: packagesError,
    refetch: refetchPackages,
  } = useAllPackages();

  const [formData, setFormData] = useState<CheckoutFormData>(INITIAL_FORM);
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);

  const hasUnavailableItems = useMemo(
    () =>
      !packagesLoading &&
      cart.some(item => !allPackages.some(p => p.id === item.packageId)),
    [packagesLoading, cart, allPackages],
  );

  const subtotal = useMemo(
    () =>
      cart.reduce((acc, item) => {
        const pkg = allPackages.find(p => p.id === item.packageId);
        return acc + (pkg ? pkg.price * item.quantity : 0);
      }, 0),
    [cart, allPackages],
  );

  const totalPacks = useMemo(
    () =>
      cart.reduce((acc, item) => {
        const pkg = allPackages.find(p => p.id === item.packageId);
        return acc + (pkg ? pkg.containers * item.quantity : 0);
      }, 0),
    [cart, allPackages],
  );

  const finalDeliveryFee = useMemo(
    () => calcDeliveryFee(formData.state, `${formData.address} ${formData.city}`, totalPacks),
    [formData.state, formData.address, formData.city, totalPacks],
  );

  const total = subtotal + finalDeliveryFee;
  const handleInputChange = (
    e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleNext = (e: FormEvent) => {
    e.preventDefault();

    if (step === 1) {
      const name = formData.name.trim();
      const nameParts = name.split(/\s+/);
      const nameRegex = /^[a-zA-Z\s.-]+$/;

      if (nameParts.length < 2 || nameParts.some(p => p.length < 2) || !nameRegex.test(name)) {
        showAlert({ title: 'Invalid name', message: 'Please enter a valid full name (e.g., John Doe). No numbers or symbols allowed.' });
        return;
      }
      if (!validateEmail(formData.email)) {
        showAlert({ title: 'Invalid email', message: 'Please enter a valid email address.' });
        return;
      }
      if (!validatePhone(formData.phone) || formData.phone.trim().length < 10) {
        showAlert({ title: 'Invalid phone number', message: 'Please enter a valid 10-15 digit phone number.' });
        return;
      }

    }

    if (step === 2) {
      if (formData.address.trim().length < 10) {
        showAlert({ title: 'Incomplete address', message: 'Please enter a more detailed delivery address (street, house number, etc).' });
        return;
      }
      if (formData.city.trim().length < 3) {
        showAlert({ title: 'City required', message: 'Please enter a valid city or local government area.' });
        return;
      }
    }

    setStep(prev => prev + 1);
    window.scrollTo(0, 0);
  };

  const handleBack = () => {
    setStep(prev => prev - 1);
    window.scrollTo(0, 0);
  };

  /** Creates the order server-side; the server computes the authoritative total. */
  const createOrder = async (method: 'cod' | 'payaza' | 'korapay') => {
    if (packagesLoading) {
      throw new Error('Please wait for the latest prices to finish loading.');
    }
    if (hasUnavailableItems) {
      throw new Error('One or more items in your cart are no longer available. Please return to your cart and remove them.');
    }

    const res = await fetch(`${API_BASE}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: cart.map(i => ({ packageId: i.packageId, quantity: i.quantity })),
        expectedTotal: total,
        name: formData.name.trim(),
        email: formData.email.trim().toLowerCase(),
        phone: formData.phone.trim(),
        altPhone: formData.altPhone.trim(),
        address: formData.address.trim(),
        city: formData.city.trim(),
        state: formData.state,
        notes: formData.notes.trim(),
        paymentMethod: method,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      if (res.status === 409 && err?.code === 'PRICE_CHANGED') {
        await refetchPackages();
        throw new Error(
          `Prices were just updated (new total: ₦${Number(err.totalAmount).toLocaleString('en-NG')}). Your summary has been refreshed — please review and confirm again.`,
        );
      }
      throw new Error(err?.error ?? `Order failed (${res.status})`);
    }
    return (await res.json()) as {
      orderId: string;
      paymentReference: string;
      totalAmount: number;
    };
  };

  const handlePayment = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);

    try {
      if (gatewayChoice === 'payaza') {
        const order = await createOrder('payaza');
        const nameParts = formData.name.trim().split(' ');
        const firstName = nameParts[0];
        const lastName = nameParts.slice(1).join(' ') || firstName;
        const redirectUrl = `${window.location.origin}/thank-you?paymentMethod=online&gateway=payaza&reference=${encodeURIComponent(order.paymentReference)}`;

        window.location.href =
          `https://business.payaza.africa/payment-page` +
          `?merchant_key=${encodeURIComponent(import.meta.env.VITE_PAYAZA_PUBLIC_KEY)}` +
          `&connection_mode=Live` +
          `&checkout_amount=${encodeURIComponent(order.totalAmount)}` +
          `&currency_code=NGN` +
          `&email_address=${encodeURIComponent(formData.email.trim().toLowerCase())}` +
          `&first_name=${encodeURIComponent(firstName)}` +
          `&last_name=${encodeURIComponent(lastName)}` +
          `&phone_number=${encodeURIComponent(formData.phone.trim())}` +
          `&transaction_reference=${encodeURIComponent(order.paymentReference)}` +
          `&redirect_url=${encodeURIComponent(redirectUrl)}`;
        return;
      }

      try {
        await loadKorapay();
      } catch {
        showAlert({ title: 'Payment unavailable', message: 'Could not load the payment gateway. Please check your connection and try again.' });
        setLoading(false);
        return;
      }

      const order = await createOrder('korapay');
      window.Korapay.initialize({
        key: import.meta.env.VITE_KORAPAY_PUBLIC_KEY,
        amount: order.totalAmount,
        currency: 'NGN',
        reference: order.paymentReference,
        customer: {
          name: formData.name.trim(),
          email: formData.email.trim().toLowerCase(),
        },
        notification_url: `${API_BASE || window.location.origin}/api/payments/webhooks/korapay`,
        onClose: () => setLoading(false),
        onSuccess: async () => {
          try {
            const res = await fetch(`${API_BASE}/api/payments/verify-korapay`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ reference: order.paymentReference }),
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data.status === 'success') {
              navigate('/thank-you', { state: { paymentMethod: 'online' } });
            } else {
              const status = data.status === 'failed' || data.status === 'pending' ? data.status : 'error';
              navigate(`/payment-status?status=${status}&gateway=korapay&reference=${encodeURIComponent(order.paymentReference)}`);
            }
          } catch (error) {
            console.error('Post-payment verification error:', error);
            navigate(`/payment-status?status=error&gateway=korapay&reference=${encodeURIComponent(order.paymentReference)}`);
          } finally {
            setLoading(false);
          }
        },
        onFailed: () => {
          showAlert({ title: 'Payment failed', message: 'Payment failed. Please try again.' });
          setLoading(false);
        },
      });
    } catch (error) {
      console.error('Checkout error:', error);
      showAlert({ title: 'Could not place order', message: error instanceof Error ? error.message : 'Something went wrong. Please try again.' });
      setLoading(false);
    }
  };

  const handleCODSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);

    try {
      await createOrder('cod');
      navigate('/thank-you', { state: { paymentMethod: 'cod', phone: formData.phone.trim() } });
    } catch (error) {
      console.error('COD order error:', error);
      showAlert({ title: 'Could not place order', message: error instanceof Error ? error.message : 'Something went wrong. Please try again.' });
      setLoading(false);
    }
  };
  return {
    // state
    cart,
    allPackages,
    formData,
    step,
    setStep,
    loading,
    packagesLoading,
    packagesError,
    hasUnavailableItems,
    refetchPackages,
    paymentMethod,
    setPaymentMethod,
    gatewayChoice,
    setGatewayChoice,
    // computed
    subtotal,
    finalDeliveryFee,
    total,
    // handlers
    handleInputChange,
    handleNext,
    handleBack,
    handlePayment,
    handleCODSubmit,
  };
}
