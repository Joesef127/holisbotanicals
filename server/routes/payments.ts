import { Hono, type Context } from 'hono';
import { and, eq, ne, isNull, or } from 'drizzle-orm';
import { createHmac } from 'node:crypto';
import { db } from '../db';
import { orders } from '../db/schema';
import { sendOrderConfirmationEmail } from '../utils/email';
import { syncToSheet } from '../utils/sheets';
import { safeEqual } from '../utils/validation';
import { rateLimit } from '../middleware/rateLimit';
import { logAudit } from '../utils/audit';
import type { OrderRow } from '../utils/orders';

const payments = new Hono();

type GatewayResult =
  | { state: 'success'; amount: number; currency: string }
  | { state: 'failed' | 'pending' }
  | { state: 'error'; message: string };

async function findOrderByReference(reference: string): Promise<OrderRow | undefined> {
  const [row] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.paymentReference, reference), isNull(orders.deletedAt)))
    .limit(1);
  return row;
}

async function queryPayaza(reference: string): Promise<GatewayResult> {
  const secret = process.env.PAYAZA_SECRET_KEY;
  if (!secret) return { state: 'error', message: 'Payment gateway not configured' };
  try {
    const res = await fetch(
      `https://api.payaza.africa/live/merchant-collection/transfer_notification_controller/merchant/transaction-query?merchant_reference=${encodeURIComponent(reference)}`,
      {
        headers: {
          Authorization: `Payaza ${Buffer.from(secret).toString('base64')}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!res.ok) return { state: 'error', message: `Gateway responded ${res.status}` };
    const json = (await res.json().catch(() => null)) as {
      data?: { transaction_status?: string; amount_received?: number | string; currency?: string };
    } | null;
    const d = json?.data;
    const status = d?.transaction_status;
    if (status === 'Completed') {
      return { state: 'success', amount: Number(d?.amount_received), currency: (d?.currency ?? 'NGN').toUpperCase() };
    }
    if (status === 'Failed' || status === 'Cancelled' || status === 'Reversed') return { state: 'failed' };
    return { state: 'pending' };
  } catch (err) {
    console.error('[payaza] verify error:', err);
    return { state: 'error', message: 'Failed to reach payment gateway' };
  }
}

async function queryKorapay(reference: string): Promise<GatewayResult> {
  const secret = process.env.KORAPAY_SECRET_KEY;
  if (!secret) return { state: 'error', message: 'Payment gateway not configured' };
  try {
    const res = await fetch(
      `https://api.korapay.com/merchant/api/v1/charges/${encodeURIComponent(reference)}`,
      { headers: { Authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(10000) },
    );
    if (!res.ok) return { state: 'error', message: `Gateway responded ${res.status}` };
    const json = (await res.json().catch(() => null)) as {
      data?: { status?: string; amount?: number | string; currency?: string };
    } | null;
    const d = json?.data;
    if (d?.status === 'success') {
      return { state: 'success', amount: Number(d.amount), currency: (d.currency ?? 'NGN').toUpperCase() };
    }
    if (d?.status === 'failed') return { state: 'failed' };
    return { state: 'pending' };
  } catch (err) {
    console.error('[korapay] verify error:', err);
    return { state: 'error', message: 'Failed to reach payment gateway' };
  }
}

/**
 * Atomically marks the order paid (only the first caller wins) and fires the
 * confirmation email + sheet sync exactly once.
 */
export async function markOrderPaid(order: OrderRow): Promise<void> {
  const [updated] = await db
    .update(orders)
    .set({ paymentStatus: 'paid', checkoutStep: 'payment_completed' })
    .where(and(eq(orders.id, order.id), or(isNull(orders.paymentStatus), ne(orders.paymentStatus, 'paid'))))
    .returning();

  const current = updated ?? order;
  if (current.confirmationEmailSent) return;

  // Claim the email slot atomically to prevent webhook/redirect double sends.
  const [claimed] = await db
    .update(orders)
    .set({ confirmationEmailSent: true })
    .where(and(eq(orders.id, order.id), eq(orders.confirmationEmailSent, false)))
    .returning();
  if (!claimed) return;

  const sent = await sendOrderConfirmationEmail({
    orderId: claimed.orderId,
    name: claimed.name,
    email: claimed.email,
    phone: claimed.phone,
    shippingAddress: claimed.shippingAddress,
    itemsOrdered: claimed.itemsOrdered,
    deliveryFee: claimed.deliveryFee,
    totalAmount: claimed.totalAmount,
    paymentMethod: claimed.paymentMethod,
    notes: claimed.notes,
  });
  if (!sent) {
    await db.update(orders).set({ confirmationEmailSent: false }).where(eq(orders.id, claimed.id));
  }
  await syncToSheet(orderToSheetPayload(claimed, 'payment_completed', 'paid'));
}

export function orderToSheetPayload(o: OrderRow, step: string, status?: string) {
  return {
    source: 'order',
    order_id: o.orderId,
    name: o.name,
    email: o.email,
    phone: o.phone,
    alt_phone: o.altPhone ?? '',
    shipping_address: o.shippingAddress,
    notes: o.notes ?? '',
    items_ordered: o.itemsOrdered,
    delivery_fee: o.deliveryFee,
    total_amount: o.totalAmount,
    payment_method: o.paymentMethod ?? '',
    payment_reference: o.paymentReference ?? '',
    payment_status: status ?? o.paymentStatus ?? '',
    checkout_step: step,
  };
}

async function verify(
  reference: string,
  gateway: 'payaza' | 'korapay',
  c?: Context,
  actorType: 'customer' | 'webhook' = 'customer',
) {
  const order = await findOrderByReference(reference);
  if (!order) return { code: 404 as const, body: { status: 'unknown', message: 'Transaction reference not found' } };

  if (order.paymentStatus === 'paid') {
    return { code: 200 as const, body: { status: 'success', orderId: order.orderId, totalAmount: order.totalAmount } };
  }

  const result = gateway === 'payaza' ? await queryPayaza(reference) : await queryKorapay(reference);

  if (result.state === 'error') return { code: 502 as const, body: { status: 'error', message: result.message } };
  if (result.state === 'failed') {
    await db.update(orders).set({ paymentStatus: 'failed', checkoutStep: 'payment_failed' }).where(eq(orders.id, order.id));
    await logAudit(c ?? null, {
      action: 'payment.failed',
      category: 'payment',
      severity: 'warning',
      actorType,
      actorId: actorType === 'webhook' ? gateway : (order.email || order.phone),
      entityType: 'order',
      entityId: order.orderId,
      summary: `${gateway} payment failed for order ${order.orderId}`,
      metadata: { gateway, reference },
    });
    return { code: 200 as const, body: { status: 'failed', orderId: order.orderId } };
  }
  if (result.state !== 'success') return { code: 200 as const, body: { status: 'pending', orderId: order.orderId } };

  if (result.currency !== 'NGN' || !(result.amount >= order.totalAmount)) {
    console.error(`[payments] amount/currency mismatch for ${reference}: got ${result.amount} ${result.currency}, expected ${order.totalAmount}`);
    await db.update(orders).set({ paymentStatus: 'underpaid', checkoutStep: 'payment_mismatch' }).where(eq(orders.id, order.id));
    await logAudit(c ?? null, {
      action: 'payment.underpaid',
      category: 'payment',
      severity: 'critical',
      actorType,
      actorId: actorType === 'webhook' ? gateway : (order.email || order.phone),
      entityType: 'order',
      entityId: order.orderId,
      summary: `Underpaid/mismatched ${gateway} payment for ${order.orderId}: got ${result.amount} ${result.currency}, expected ₦${order.totalAmount.toLocaleString('en-NG')}`,
      metadata: { gateway, reference, receivedAmount: result.amount, receivedCurrency: result.currency, expectedAmount: order.totalAmount },
    });
    return { code: 200 as const, body: { status: 'failed', orderId: order.orderId, message: 'Amount mismatch' } };
  }

  await markOrderPaid(order);
  await logAudit(c ?? null, {
    action: 'payment.verified_paid',
    category: 'payment',
    actorType,
    actorId: actorType === 'webhook' ? gateway : (order.email || order.phone),
    entityType: 'order',
    entityId: order.orderId,
    summary: `Verified ${gateway} payment for order ${order.orderId} (₦${order.totalAmount.toLocaleString('en-NG')})`,
    metadata: { gateway, reference, amount: result.amount, currency: result.currency },
  });
  return { code: 200 as const, body: { status: 'success', orderId: order.orderId, totalAmount: order.totalAmount } };
}

const limiter = rateLimit({ name: 'payments-verify', limit: 30, windowSeconds: 60 });

payments.post('/verify-payaza', limiter, async (c) => {
  const { reference } = await c.req.json<{ reference?: string }>().catch(() => ({ reference: undefined }));
  if (!reference || typeof reference !== 'string') return c.json({ error: 'Missing transaction reference' }, 400);
  const r = await verify(reference, 'payaza', c, 'customer');
  return c.json(r.body, r.code);
});

payments.post('/verify-korapay', limiter, async (c) => {
  const { reference } = await c.req.json<{ reference?: string }>().catch(() => ({ reference: undefined }));
  if (!reference || typeof reference !== 'string') return c.json({ error: 'Missing transaction reference' }, 400);
  const r = await verify(reference, 'korapay', c, 'customer');
  return c.json(r.body, r.code);
});

// KoraPay webhook — HMAC-SHA256 of JSON.stringify(data) using the secret key.
payments.post('/webhooks/korapay', async (c) => {
  const secret = process.env.KORAPAY_SECRET_KEY;
  if (!secret) return c.json({ error: 'Not configured' }, 500);
  const payload = (await c.req.json().catch(() => null)) as { event?: string; data?: { reference?: string } } | null;
  const signature = c.req.header('x-korapay-signature') ?? '';
  if (!payload?.data) return c.json({ error: 'Invalid payload' }, 400);
  const expected = createHmac('sha256', secret).update(JSON.stringify(payload.data)).digest('hex');
  if (!signature || !safeEqual(signature, expected)) {
    await logAudit(c, {
      action: 'payment.webhook_invalid_signature',
      category: 'payment',
      severity: 'critical',
      actorType: 'webhook',
      actorId: 'korapay',
      summary: 'Rejected KoraPay webhook with invalid HMAC signature',
      metadata: { event: payload.event ?? null },
    });
    return c.json({ error: 'Invalid signature' }, 401);
  }

  const reference = payload.data.reference;
  if (reference && payload.event === 'charge.success') await verify(reference, 'korapay', c, 'webhook');
  return c.json({ received: true });
});

// Payaza webhook — no reliable signature scheme is documented, so we never
// trust the payload; we only use it as a trigger and re-query the gateway.
payments.post('/webhooks/payaza', async (c) => {
  const payload = (await c.req.json().catch(() => null)) as
    | { transaction_reference?: string; merchant_reference?: string; reference?: string }
    | null;
  const reference = payload?.transaction_reference ?? payload?.merchant_reference ?? payload?.reference;
  if (reference && typeof reference === 'string') await verify(reference, 'payaza', c, 'webhook');
  return c.json({ received: true });
});

export default payments;
