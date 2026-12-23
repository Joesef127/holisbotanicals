import { Hono } from 'hono';
import type { Context } from 'hono';
import { inArray, isNull, and, sql, asc } from 'drizzle-orm';
import { db } from '../db';
import { orders, distributors, newsletterSubscribers, contactMessages, prostanonePackages, menosetPackages } from '../db/schema';
import { computeOrderAnalytics, isValidAnalyticsRange } from '../utils/analytics';
import { requireAdmin } from '../middleware/auth';
import { rateLimit } from '../middleware/rateLimit';
import { syncToSheet } from '../utils/sheets';
import { sendOrderConfirmationEmail } from '../utils/email';
import { isValidEmail, parseDeleteBody, parsePagination } from '../utils/validation';
import { logAudit } from '../utils/audit';
import {
  validateOrderInput,
  priceOrder,
  generateOrderId,
  generatePaymentReference,
  PAYMENT_METHOD_LABEL,
} from '../utils/orders';

const data = new Hono();

const publicFormLimit = rateLimit({ name: 'public-form', limit: 10, windowSeconds: 60 });

// GET /api/ping — lightweight health check / keep-alive
data.get('/ping', (c) => c.json({ ok: true }));

// POST /api/orders — creates an order with server-authoritative pricing.
// Client-sent totals / statuses are ignored.
data.post('/orders', publicFormLimit, async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body !== 'object') return c.json({ error: 'Invalid JSON body' }, 400);

  const parsed = validateOrderInput(body);
  if ('error' in parsed) return c.json({ error: parsed.error }, 400);
  const v = parsed.value;

  const priced = await priceOrder(v.items, v.state, v.address, v.city);
  if ('error' in priced) return c.json({ error: priced.error }, 400);

  if (v.expectedTotal !== undefined && v.expectedTotal !== priced.totalAmount) {
    await logAudit(c, {
      action: 'order.price_mismatch_blocked',
      category: 'order',
      severity: 'warning',
      actorType: 'customer',
      actorId: v.email || v.phone,
      entityType: 'order',
      summary: `Blocked order due to price mismatch (client saw ₦${v.expectedTotal.toLocaleString('en-NG')}, server ₦${priced.totalAmount.toLocaleString('en-NG')})`,
      metadata: {
        expectedTotal: v.expectedTotal,
        serverTotal: priced.totalAmount,
        items: priced.items,
        state: v.state,
        paymentMethod: v.paymentMethod,
      },
    });
    return c.json(
      {
        error: 'Prices have been updated since you loaded the page. Please review the latest total and try again.',
        code: 'PRICE_CHANGED',
        expectedTotal: v.expectedTotal,
        subtotal: priced.subtotal,
        deliveryFee: priced.deliveryFee,
        totalAmount: priced.totalAmount,
        items: priced.items,
      },
      409,
    );
  }

  const isCod = v.paymentMethod === 'cod';
  const orderId = generateOrderId(typeof body.source === 'string' && body.source === 'cta' ? 'CTA-' : '');
  const paymentReference = generatePaymentReference();
  const shippingAddress = [v.address, v.city, v.state].filter(Boolean).join(', ');

  const [created] = await db
    .insert(orders)
    .values({
      orderId,
      name: v.name,
      email: v.email,
      phone: v.phone,
      altPhone: v.altPhone || null,
      shippingAddress,
      notes: v.notes || null,
      itemsOrdered: priced.itemsOrdered,
      deliveryFee: priced.deliveryFee,
      totalAmount: priced.totalAmount,
      paymentMethod: PAYMENT_METHOD_LABEL[v.paymentMethod],
      paymentReference,
      paymentStatus: isCod ? 'cod_pending' : 'pending',
      checkoutStep: isCod ? 'cod_order_placed' : `${v.paymentMethod}_payment_initiated`,
    })
    .returning();

  if (isCod) {
    // COD orders are confirmed on placement. Claim the email slot to avoid duplicates.
    const emailSent = await sendOrderConfirmationEmail({
      orderId,
      name: v.name,
      email: v.email,
      phone: v.phone,
      shippingAddress,
      itemsOrdered: priced.itemsOrdered,
      deliveryFee: priced.deliveryFee,
      totalAmount: priced.totalAmount,
      paymentMethod: PAYMENT_METHOD_LABEL.cod,
      notes: v.notes,
    });
    if (emailSent) {
      await db.update(orders).set({ confirmationEmailSent: true }).where(inArray(orders.id, [created.id]));
    }
  }

  await syncToSheet({
    source: 'order',
    order_id: orderId,
    name: v.name,
    email: v.email,
    phone: v.phone,
    alt_phone: v.altPhone,
    shipping_address: shippingAddress,
    notes: v.notes,
    items_ordered: priced.itemsOrdered,
    delivery_fee: priced.deliveryFee,
    total_amount: priced.totalAmount,
    payment_method: PAYMENT_METHOD_LABEL[v.paymentMethod],
    payment_reference: paymentReference,
    payment_status: created.paymentStatus ?? '',
    checkout_step: created.checkoutStep ?? '',
  });

  await logAudit(c, {
    action: 'order.created',
    category: 'order',
    actorType: 'customer',
    actorId: v.email || v.phone,
    entityType: 'order',
    entityId: orderId,
    summary: `New ${PAYMENT_METHOD_LABEL[v.paymentMethod]} order ${orderId} — ₦${priced.totalAmount.toLocaleString('en-NG')}`,
    metadata: {
      orderId,
      itemsOrdered: priced.itemsOrdered,
      subtotal: priced.subtotal,
      deliveryFee: priced.deliveryFee,
      totalAmount: priced.totalAmount,
      paymentMethod: v.paymentMethod,
      state: v.state,
    },
  });

  return c.json(
    {
      orderId,
      paymentReference,
      subtotal: priced.subtotal,
      deliveryFee: priced.deliveryFee,
      totalAmount: priced.totalAmount,
      itemsOrdered: priced.itemsOrdered,
    },
    201,
  );
});

// GET /api/orders — admin only (paginated, excludes soft-deleted)
data.get('/orders', requireAdmin, async (c) => {
  const { limit, offset } = parsePagination(c.req.query('page'), c.req.query('limit'));
  const rows = await db
    .select()
    .from(orders)
    .where(isNull(orders.deletedAt))
    .orderBy(asc(orders.createdAt), asc(orders.id))
    .limit(limit)
    .offset(offset);
  return c.json(rows);
});

/**
 * Shared handler for admin DELETE endpoints. Requires `{ ids: number[] }` (non-empty)
 * or an explicit `{ clearAll: true }`; never defaults to wiping the table.
 */
async function handleDelete(
  c: Context,
  run: (ids: number[] | null) => Promise<unknown>,
) {
  const body = await c.req.json().catch(() => null);
  const parsed = parseDeleteBody(body);
  if (!parsed.ok) {
    return c.json({ error: 'Provide a non-empty "ids" array or { "clearAll": true }' }, 400);
  }
  await run(parsed.ids);
  return c.json({ success: true });
}

// DELETE /api/orders — admin only; soft delete to preserve financial records
data.delete('/orders', requireAdmin, (c) =>
  handleDelete(c, async (ids) => {
    await db
      .update(orders)
      .set({ deletedAt: new Date() })
      .where(ids ? and(inArray(orders.id, ids), isNull(orders.deletedAt)) : isNull(orders.deletedAt));
    await logAudit(c, {
      action: 'order.deleted',
      category: 'order',
      severity: ids ? 'warning' : 'critical',
      actorType: 'admin',
      entityType: 'order',
      summary: ids ? `Soft-deleted ${ids.length} order(s)` : 'Soft-deleted ALL orders',
      metadata: ids ? { ids } : { clearAll: true },
    });
  }),
);

// POST /api/distributors — public (form submission)
data.post('/distributors', publicFormLimit, async (c) => {
  const body = await c.req
    .json<{
      fullName: string;
      phone: string;
      email: string;
      state: string;
      businessType?: string;
      expectedMonthlyOrder?: string;
      message?: string;
    }>()
    .catch(() => null);
  if (!body?.fullName || !body.phone || !isValidEmail(body.email) || !body.state) {
    return c.json({ error: 'fullName, phone, a valid email and state are required' }, 400);
  }

  const [created] = await db
    .insert(distributors)
    .values({
      fullName: body.fullName.trim(),
      phone: body.phone.trim(),
      email: body.email.trim().toLowerCase(),
      state: body.state,
      businessType: body.businessType,
      expectedMonthlyOrder: body.expectedMonthlyOrder,
      message: body.message,
    })
    .returning();

  await syncToSheet({
    source: 'distributor',
    full_name: created.fullName,
    phone: created.phone,
    email: created.email,
    state: created.state,
    business_type: created.businessType ?? '',
    expected_monthly_order: created.expectedMonthlyOrder ?? '',
    message: created.message ?? '',
  });

  await logAudit(c, {
    action: 'distributor.submitted',
    category: 'lead',
    actorType: 'customer',
    actorId: created.email,
    entityType: 'distributor',
    entityId: String(created.id),
    summary: `New distributor application from ${created.fullName} (${created.state})`,
    metadata: { state: created.state, businessType: created.businessType ?? null },
  });

  return c.json(created, 201);
});

// GET /api/distributors — admin only
data.get('/distributors', requireAdmin, async (c) => {
  const { limit, offset } = parsePagination(c.req.query('page'), c.req.query('limit'));
  const rows = await db
    .select()
    .from(distributors)
    .orderBy(asc(distributors.createdAt), asc(distributors.id))
    .limit(limit)
    .offset(offset);
  return c.json(rows);
});

// DELETE /api/distributors — admin only
data.delete('/distributors', requireAdmin, (c) =>
  handleDelete(c, async (ids) => {
    if (ids) await db.delete(distributors).where(inArray(distributors.id, ids));
    else await db.delete(distributors);
    await logAudit(c, {
      action: 'distributor.deleted',
      category: 'lead',
      severity: ids ? 'warning' : 'critical',
      actorType: 'admin',
      entityType: 'distributor',
      summary: ids ? `Deleted ${ids.length} distributor application(s)` : 'Deleted ALL distributor applications',
      metadata: ids ? { ids } : { clearAll: true },
    });
  }),
);

// POST /api/subscribers — public (newsletter popup)
data.post('/subscribers', publicFormLimit, async (c) => {
  const body = await c.req.json<{ email: string; name?: string }>().catch(() => null);

  if (!body || !isValidEmail(body.email)) return c.json({ error: 'A valid email is required' }, 400);

  const email = body.email.toLowerCase().trim();
  const [created] = await db
    .insert(newsletterSubscribers)
    .values({ email, name: body.name })
    .onConflictDoNothing()
    .returning();

  if (created) {
    await syncToSheet({ source: 'newsletter', email, name: body.name ?? '' });
    await logAudit(c, {
      action: 'subscriber.created',
      category: 'lead',
      actorType: 'customer',
      actorId: email,
      entityType: 'subscriber',
      entityId: String(created.id),
      summary: `New newsletter subscriber: ${email}`,
    });
  }

  return c.json({ success: true, created: !!created });
});

// GET /api/subscribers — admin only
data.get('/subscribers', requireAdmin, async (c) => {
  const { limit, offset } = parsePagination(c.req.query('page'), c.req.query('limit'));
  const rows = await db
    .select()
    .from(newsletterSubscribers)
    .orderBy(asc(newsletterSubscribers.createdAt), asc(newsletterSubscribers.id))
    .limit(limit)
    .offset(offset);
  return c.json(rows);
});

// DELETE /api/subscribers — admin only
data.delete('/subscribers', requireAdmin, (c) =>
  handleDelete(c, async (ids) => {
    if (ids) await db.delete(newsletterSubscribers).where(inArray(newsletterSubscribers.id, ids));
    else await db.delete(newsletterSubscribers);
    await logAudit(c, {
      action: 'subscriber.deleted',
      category: 'lead',
      severity: ids ? 'warning' : 'critical',
      actorType: 'admin',
      entityType: 'subscriber',
      summary: ids ? `Deleted ${ids.length} newsletter subscriber(s)` : 'Deleted ALL newsletter subscribers',
      metadata: ids ? { ids } : { clearAll: true },
    });
  }),
);

// POST /api/contacts — public (contact form)
data.post('/contacts', publicFormLimit, async (c) => {
  const body = await c.req.json<{ name: string; email: string; message: string }>().catch(() => null);
  if (!body?.name || !body.message || !isValidEmail(body.email)) {
    return c.json({ error: 'name, a valid email and message are required' }, 400);
  }

  const [created] = await db
    .insert(contactMessages)
    .values({
      name: body.name.trim(),
      email: body.email.trim().toLowerCase(),
      message: body.message.trim(),
    })
    .returning();

  await syncToSheet({
    source: 'contact',
    name: created.name,
    email: created.email,
    message: created.message,
  });

  await logAudit(c, {
    action: 'contact.submitted',
    category: 'lead',
    actorType: 'customer',
    actorId: created.email,
    entityType: 'contact',
    entityId: String(created.id),
    summary: `New contact message from ${created.name}`,
  });

  return c.json(created, 201);
});

// GET /api/contacts — admin only
data.get('/contacts', requireAdmin, async (c) => {
  const { limit, offset } = parsePagination(c.req.query('page'), c.req.query('limit'));
  const rows = await db
    .select()
    .from(contactMessages)
    .orderBy(asc(contactMessages.createdAt), asc(contactMessages.id))
    .limit(limit)
    .offset(offset);
  return c.json(rows);
});

// DELETE /api/contacts — admin only
data.delete('/contacts', requireAdmin, (c) =>
  handleDelete(c, async (ids) => {
    if (ids) await db.delete(contactMessages).where(inArray(contactMessages.id, ids));
    else await db.delete(contactMessages);
    await logAudit(c, {
      action: 'contact.deleted',
      category: 'lead',
      severity: ids ? 'warning' : 'critical',
      actorType: 'admin',
      entityType: 'contact',
      summary: ids ? `Deleted ${ids.length} contact message(s)` : 'Deleted ALL contact messages',
      metadata: ids ? { ids } : { clearAll: true },
    });
  }),
);

// GET /api/stats — admin only, returns counts and revenue via SQL aggregates
data.get('/stats', requireAdmin, async (c) => {
  const [[o], [d], [s], [cm]] = await Promise.all([
    db
      .select({
        total: sql<number>`count(*)::int`,
        paid: sql<number>`(count(*) filter (where ${orders.paymentStatus} in ('success','completed','paid') or ${orders.paymentMethod} = 'Cash on Delivery (COD)'))::int`,
        codOrders: sql<number>`(count(*) filter (where ${orders.paymentMethod} = 'Cash on Delivery (COD)'))::int`,
        onlinePaidOrders: sql<number>`(count(*) filter (where ${orders.paymentStatus} in ('success','completed','paid')))::int`,
        revenue: sql<number>`coalesce(sum(${orders.totalAmount}) filter (where ${orders.paymentStatus} in ('success','completed','paid') or ${orders.paymentMethod} = 'Cash on Delivery (COD)'), 0)::int`,
      })
      .from(orders)
      .where(isNull(orders.deletedAt)),
    db.select({ n: sql<number>`count(*)::int` }).from(distributors),
    db.select({ n: sql<number>`count(*)::int` }).from(newsletterSubscribers),
    db.select({ n: sql<number>`count(*)::int` }).from(contactMessages),
  ]);

  return c.json({
    orders: o.total,
    paidOrders: o.paid,
    codOrders: o.codOrders,
    onlinePaidOrders: o.onlinePaidOrders,
    revenue: o.revenue,
    distributors: d.n,
    subscribers: s.n,
    contacts: cm.n,
  });
});

// GET /api/analytics — admin only, range-aware trends, deltas, product/payment mix & top states
data.get('/analytics', requireAdmin, async (c) => {
  const rawRange = c.req.query('range');
  const range = isValidAnalyticsRange(rawRange) ? rawRange : '30d';

  const [orderRows, prosRows, menoRows] = await Promise.all([
    db
      .select({
        id: orders.id,
        totalAmount: orders.totalAmount,
        paymentStatus: orders.paymentStatus,
        paymentMethod: orders.paymentMethod,
        itemsOrdered: orders.itemsOrdered,
        shippingAddress: orders.shippingAddress,
        createdAt: orders.createdAt,
      })
      .from(orders)
      .where(isNull(orders.deletedAt)),
    db.select({ name: prostanonePackages.name }).from(prostanonePackages),
    db.select({ name: menosetPackages.name }).from(menosetPackages),
  ]);

  const analytics = computeOrderAnalytics(orderRows, range, {
    prostanoneNames: prosRows.map((p) => p.name),
    menosetNames: menoRows.map((p) => p.name),
  });

  c.header('Cache-Control', 'no-store');
  return c.json(analytics);
});

export default data;
