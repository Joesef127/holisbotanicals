import { Hono } from 'hono';
import { and, desc, eq, gte, ilike, lte, or, sql, type SQL } from 'drizzle-orm';
import { db } from '../db';
import { auditLogs } from '../db/schema';
import { requireAdmin } from '../middleware/auth';

const auditLogsRoute = new Hono();

// Append-only by design: only GET is exposed (no PUT/PATCH/DELETE).
auditLogsRoute.get('/', requireAdmin, async (c) => {
  const rawPage = Number(c.req.query('page') ?? 1);
  const rawLimit = Number(c.req.query('limit') ?? 30);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(Math.floor(rawLimit), 100) : 30;
  const offset = (page - 1) * limit;

  const category = c.req.query('category')?.trim();
  const severity = c.req.query('severity')?.trim();
  const actorType = c.req.query('actorType')?.trim();
  const action = c.req.query('action')?.trim();
  const search = c.req.query('search')?.trim();
  const from = c.req.query('from')?.trim();
  const to = c.req.query('to')?.trim();

  const conditions: SQL[] = [];

  if (category && category !== 'all') conditions.push(eq(auditLogs.category, category));
  if (severity && severity !== 'all') conditions.push(eq(auditLogs.severity, severity));
  if (actorType && actorType !== 'all') conditions.push(eq(auditLogs.actorType, actorType));
  if (action) conditions.push(eq(auditLogs.action, action));

  if (from) {
    const fromDate = new Date(from);
    if (!Number.isNaN(fromDate.getTime())) {
      conditions.push(gte(auditLogs.createdAt, fromDate));
    }
  }
  if (to) {
    const toDate = new Date(to);
    if (!Number.isNaN(toDate.getTime())) {
      conditions.push(lte(auditLogs.createdAt, toDate));
    }
  }

  if (search) {
    const pattern = `%${search}%`;
    const searchCond = or(
      ilike(auditLogs.summary, pattern),
      ilike(auditLogs.action, pattern),
      ilike(auditLogs.actorId, pattern),
      ilike(auditLogs.entityId, pattern),
    );
    if (searchCond) conditions.push(searchCond);
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [countRow] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(auditLogs)
    .where(whereClause);

  const items = await db
    .select()
    .from(auditLogs)
    .where(whereClause)
    .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
    .limit(limit)
    .offset(offset);

  const total = Number(countRow?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / limit));

  return c.json({ items, total, page, limit, totalPages });
});

export default auditLogsRoute;
