import React, { useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { useNavigate, useLocation } from 'react-router-dom';
import { useSeoMeta } from '../hooks/useSeoMeta';
import { API_BASE } from '../lib/constants';
import OrderHeader from '../components/thank-you/OrderHeader';
import OrderInfoSection from '../components/thank-you/OrderInfoSection';
import OrderActionButtons from '../components/thank-you/OrderActionButtons';
import ThankYouSkeleton from '../components/skeleton-loaders/thank-you/ThankYouSkeleton';

const ThankYou: React.FC = () => {
  useSeoMeta({
    title: "Order Confirmed - Thank You | Holis Botanicals",
    description: "Thank you for your order! Your Holis Botanicals order is being prepared. Track your order status.",
    url: "/thank-you",
    robots: "noindex",
  });

  const { clearCart } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const { paymentMethod: stateMethod, phone } = (location.state ?? {}) as { paymentMethod?: string; phone?: string };

  // Payaza redirects here with ?paymentMethod=online&reference=PR-xxx — verify before showing success
  const searchParams = new URLSearchParams(location.search);
  const queryMethod = searchParams.get('paymentMethod') ?? undefined;
  const reference = searchParams.get('reference') ?? undefined;
  const gateway = searchParams.get('gateway') === 'korapay' ? 'korapay' : 'payaza';
  const paymentMethod = stateMethod ?? queryMethod;
  const isCOD = paymentMethod === 'cod';

  const needsVerification = paymentMethod === 'online' && !!reference && !stateMethod;
  const [verifying, setVerifying] = React.useState(needsVerification);
  const hasVerifiedRef = useRef(false);

  useEffect(() => {
    if (needsVerification && reference) {
      // Verify at most once per mount (the server sends the confirmation email)
      if (hasVerifiedRef.current) return;
      hasVerifiedRef.current = true;

      fetch(`${API_BASE}/api/payments/verify-${gateway}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reference }),
      })
        .then(res => {
          if (!res.ok) throw new Error(`${res.status}`);
          return res.json();
        })
        .then(data => {
          if (data.status === 'success') {
            clearCart();
            setVerifying(false);
          } else {
            const status = data.status === 'failed' || data.status === 'pending' ? data.status : 'error';
            navigate(`/payment-status?status=${status}&reference=${encodeURIComponent(reference)}&gateway=${gateway}`, { replace: true });
          }
        })
        .catch((err) => {
          console.error('Payment verification failed:', err);
          navigate(`/payment-status?status=error&reference=${encodeURIComponent(reference)}&gateway=${gateway}`, { replace: true });
        });
    } else if (!needsVerification) {
      // COD or already-verified KoraPay — order was confirmed server-side
      clearCart();
    }
  }, [needsVerification, reference, gateway, clearCart, navigate]);
  if (verifying) return <ThankYouSkeleton />;

  return (
    <div className="min-h-screen pt-20 flex items-center justify-center bg-background px-4">
      <div className="bg-white p-8 md:p-12 rounded-3xl shadow-xl max-w-lg w-full text-center">
        <OrderHeader paymentStatus={null} isCOD={isCOD} />
        <OrderInfoSection paymentStatus={null} isCOD={isCOD} phone={phone} />
        <OrderActionButtons paymentStatus={null} />
      </div>
    </div>
  );
};

export default ThankYou;