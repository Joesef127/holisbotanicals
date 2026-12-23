import { Hono } from 'hono';
import { db } from '../db';
import { testimonials } from '../db/schema';
import { asc, eq } from 'drizzle-orm';
import { requireAdmin } from '../middleware/auth';
import { diffObjects, logAudit } from '../utils/audit';

const AUDIT_KEYS = ['productId', 'name', 'age', 'location', 'text', 'rating'] as const;

const testimonialsRoute = new Hono();

// GET /api/testimonials — public
testimonialsRoute.get('/', async (c) => {
  c.header(
    'Cache-Control',
    c.req.query('_t')
      ? 'no-store'
      : 'public, max-age=0, s-maxage=15, stale-while-revalidate=45',
  );
  const productId = c.req.query('productId');
  if (productId) {
    const rows = await db
      .select()
      .from(testimonials)
      .where(eq(testimonials.productId, productId))
      .orderBy(asc(testimonials.createdAt));
    return c.json(rows);
  }
  const rows = await db.select().from(testimonials).orderBy(asc(testimonials.createdAt));
  return c.json(rows);
});

// POST /api/testimonials — admin only
testimonialsRoute.post('/', requireAdmin, async (c) => {
  const body = await c.req.json<{
    productId?: string;
    name: string;
    age?: number | null;
    location?: string | null;
    text: string;
    rating?: number;
  }>();

  if (!body.name?.trim()) return c.json({ error: 'name is required' }, 400);
  if (!body.text?.trim()) return c.json({ error: 'text is required' }, 400);

  const inserted = await db
    .insert(testimonials)
    .values({
      productId: body.productId?.trim() || 'prostanone',
      name: body.name.trim(),
      age: body.age ?? null,
      location: body.location?.trim() || null,
      text: body.text.trim(),
      rating: body.rating ?? 5,
    })
    .returning();

  await logAudit(c, {
    action: 'testimonial.created',
    category: 'testimonial',
    actorType: 'admin',
    entityType: 'testimonial',
    entityId: String(inserted[0].id),
    summary: `Added ${inserted[0].productId} review by "${inserted[0].name}" (${inserted[0].rating}★)`,
    metadata: { productId: inserted[0].productId, name: inserted[0].name, rating: inserted[0].rating },
  });

  return c.json(inserted[0], 201);
});

// PUT /api/testimonials/:id — admin only
testimonialsRoute.put('/:id', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'));
  if (isNaN(id)) return c.json({ error: 'Invalid id' }, 400);

  const body = await c.req.json<{
    productId?: string;
    name?: string;
    age?: number | null;
    location?: string | null;
    text?: string;
    rating?: number;
  }>();

  const fields: Record<string, unknown> = {};
  if (body.productId !== undefined) fields.productId = body.productId;
  if (body.name !== undefined) fields.name = body.name.trim();
  if (body.age !== undefined) fields.age = body.age;
  if (body.location !== undefined) fields.location = body.location?.trim() || null;
  if (body.text !== undefined) fields.text = body.text.trim();
  if (body.rating !== undefined) fields.rating = body.rating;

  let before: Record<string, unknown> | null = null;
  try {
    const [existing] = await db.select().from(testimonials).where(eq(testimonials.id, id));
    before = (existing as unknown as Record<string, unknown>) ?? null;
  } catch {
    before = null;
  }

  const updated = await db
    .update(testimonials)
    .set(fields)
    .where(eq(testimonials.id, id))
    .returning();

  if (updated.length === 0) return c.json({ error: 'Testimonial not found' }, 404);

  await logAudit(c, {
    action: 'testimonial.updated',
    category: 'testimonial',
    actorType: 'admin',
    entityType: 'testimonial',
    entityId: String(id),
    summary: `Updated ${updated[0].productId} review by "${updated[0].name}"`,
    metadata: {
      productId: updated[0].productId,
      changes: diffObjects(before, updated[0] as unknown as Record<string, unknown>, AUDIT_KEYS),
    },
  });

  return c.json(updated[0]);
});

// DELETE /api/testimonials/:id — admin only
testimonialsRoute.delete('/:id', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'));
  if (isNaN(id)) return c.json({ error: 'Invalid id' }, 400);

  const deleted = await db.delete(testimonials).where(eq(testimonials.id, id)).returning();
  if (deleted.length === 0) return c.json({ error: 'Testimonial not found' }, 404);
  await logAudit(c, {
    action: 'testimonial.deleted',
    category: 'testimonial',
    severity: 'warning',
    actorType: 'admin',
    entityType: 'testimonial',
    entityId: String(id),
    summary: `Deleted ${deleted[0].productId} review by "${deleted[0].name}"`,
    metadata: { productId: deleted[0].productId, name: deleted[0].name },
  });
  return c.json({ success: true });
});

export default testimonialsRoute;
