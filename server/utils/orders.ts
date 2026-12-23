import { inArray } from 'drizzle-orm';
import { db } from '../db';
import { prostanonePackages, menosetPackages, orders } from '../db/schema';
import { calcDeliveryFee } from '../../utils/delivery';
import { isValidEmail, isValidNgPhone } from './validation';

export interface OrderItemInput {
  packageId: string;
  quantity: number;
}

export interface OrderInput {
  items?: unknown;
  name?: unknown;
  email?: unknown;
  phone?: unknown;
  altPhone?: unknown;
  address?: unknown;
  city?: unknown;
  state?: unknown;
  notes?: unknown;
  paymentMethod?: unknown;
  source?: unknown;
  expectedTotal?: unknown;
}

export type PaymentMethodKey = 'cod' | 'payaza' | 'korapay';

export const PAYMENT_METHOD_LABEL: Record<PaymentMethodKey, string> = {
  cod: 'Cash on Delivery (COD)',
  payaza: 'Online (Payaza)',
  korapay: 'Online (KoraPay)',
};

export interface PricedOrder {
  items: { packageId: string; name: string; quantity: number; unitPrice: number; containers: number }[];
  subtotal: number;
  totalPacks: number;
  deliveryFee: number;
  totalAmount: number;
  itemsOrdered: string;
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export function validateOrderInput(
  body: OrderInput,
): { ok: true; value: ValidOrder } | { ok: false; error: string } {
  const isCta = body.source === 'cta';
  const name = str(body.name);
  const email = str(body.email).toLowerCase();
  const phone = str(body.phone);
  const address = str(body.address);
  const city = str(body.city);
  const state = str(body.state);
  const method = str(body.paymentMethod) as PaymentMethodKey;

  if (name.length < 3 || name.length > 255) return { ok: false, error: 'Invalid name' };
  if (email ? !isValidEmail(email) : !isCta) return { ok: false, error: 'Invalid email' };
  if (!isValidNgPhone(phone)) return { ok: false, error: 'Invalid phone number' };
  const altPhone = str(body.altPhone);
  if (altPhone && !isValidNgPhone(altPhone)) return { ok: false, error: 'Invalid alternate phone number' };
  if (address.length < 5 || address.length > 500) return { ok: false, error: 'Invalid address' };
  if (!state) return { ok: false, error: 'State is required' };
  if (!['cod', 'payaza', 'korapay'].includes(method)) return { ok: false, error: 'Invalid payment method' };

  if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 20) {
    return { ok: false, error: 'At least one item is required' };
  }
  const items: OrderItemInput[] = [];
  for (const raw of body.items) {
    const r = raw as { packageId?: unknown; quantity?: unknown };
    if (typeof r?.packageId !== 'string' || !r.packageId) return { ok: false, error: 'Invalid item' };
    if (!Number.isInteger(r.quantity) || (r.quantity as number) < 1 || (r.quantity as number) > 50) {
      return { ok: false, error: 'Quantity must be an integer between 1 and 50' };
    }
    items.push({ packageId: r.packageId, quantity: r.quantity as number });
  }

  let expectedTotal: number | undefined;
  if (body.expectedTotal !== undefined && body.expectedTotal !== null) {
    if (
      typeof body.expectedTotal !== 'number' ||
      !Number.isFinite(body.expectedTotal) ||
      !Number.isInteger(body.expectedTotal) ||
      body.expectedTotal < 0
    ) {
      return { ok: false, error: 'Invalid expectedTotal' };
    }
    expectedTotal = body.expectedTotal;
  }

  return {
    ok: true,
    value: {
      name,
      email,
      phone,
      altPhone,
      address,
      city,
      state,
      notes: str(body.notes).slice(0, 1000),
      paymentMethod: method,
      items,
      ...(expectedTotal !== undefined ? { expectedTotal } : {}),
    },
  };
}

export interface ValidOrder {
  name: string;
  email: string;
  phone: string;
  altPhone: string;
  address: string;
  city: string;
  state: string;
  notes: string;
  paymentMethod: PaymentMethodKey;
  items: OrderItemInput[];
  expectedTotal?: number;
}

/** Compute authoritative pricing from DB package rows. */
export async function priceOrder(
  items: OrderItemInput[],
  state: string,
  address: string,
  city: string,
): Promise<PricedOrder | { error: string }> {
  const ids = Array.from(new Set(items.map((i) => i.packageId)));
  const [pros, meno] = await Promise.all([
    db.select().from(prostanonePackages).where(inArray(prostanonePackages.id, ids)),
    db.select().from(menosetPackages).where(inArray(menosetPackages.id, ids)),
  ]);
  const byId = new Map<string, { id: string; name: string; price: number; containers: number }>();
  for (const p of [...pros, ...meno]) byId.set(p.id, p);

  const priced: PricedOrder['items'] = [];
  for (const item of items) {
    const pkg = byId.get(item.packageId);
    if (!pkg) return { error: `Unknown package: ${item.packageId}` };
    priced.push({
      packageId: pkg.id,
      name: pkg.name,
      quantity: item.quantity,
      unitPrice: pkg.price,
      containers: pkg.containers,
    });
  }

  const subtotal = priced.reduce((a, i) => a + i.unitPrice * i.quantity, 0);
  const totalPacks = priced.reduce((a, i) => a + i.containers * i.quantity, 0);
  const deliveryFee = calcDeliveryFee(state, `${address} ${city}`, totalPacks);
  return {
    items: priced,
    subtotal,
    totalPacks,
    deliveryFee,
    totalAmount: subtotal + deliveryFee,
    itemsOrdered: priced
      .map((i) => `${i.quantity}x ${i.name} (₦${i.unitPrice.toLocaleString('en-NG')})`)
      .join(', '),
  };
}

function randomHex(n: number) {
  return crypto.randomUUID().replace(/-/g, '').substring(0, n).toUpperCase();
}

export function generateOrderId(prefix = ''): string {
  const now = new Date();
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${prefix}${day}${month}-${randomHex(4)}`;
}

export function generatePaymentReference(): string {
  return `PR-${Date.now()}-${randomHex(6)}`;
}

export type OrderRow = typeof orders.$inferSelect;
