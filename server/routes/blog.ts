import { Hono } from 'hono';
import sanitizeHtml from 'sanitize-html';
import { put } from '@vercel/blob';
import { db } from '../db';
import { blogPosts } from '../db/schema';
import { eq, sql, desc } from 'drizzle-orm';
import { requireAdmin } from '../middleware/auth';
import { parsePagination } from '../utils/validation';
import { diffObjects, logAudit } from '../utils/audit';

const blog = new Hono();

const COLOR_RE = [/^#[0-9a-f]{3,8}$/i, /^rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)$/i];

/** Allowlist of tags/attributes produced by the TipTap editor; https-only URLs. */
export function sanitizeBlogContent(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      'h1', 'h2', 'h3', 'h4', 'p', 'br', 'hr', 'blockquote', 'pre', 'code',
      'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'u', 's', 'mark', 'span',
      'a', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'sub', 'sup',
    ],
    allowedAttributes: {
      a: ['href', 'target', 'rel'],
      img: ['src', 'alt', 'title', 'width', 'height'],
      span: ['style'],
      mark: ['style', 'data-color'],
      p: ['style'],
      h1: ['style'],
      h2: ['style'],
      h3: ['style'],
      h4: ['style'],
      th: ['colspan', 'rowspan'],
      td: ['colspan', 'rowspan'],
    },
    allowedStyles: {
      '*': {
        color: COLOR_RE,
        'background-color': COLOR_RE,
        'text-align': [/^(left|right|center|justify)$/],
      },
    },
    allowedSchemes: ['https', 'mailto'],
    allowedSchemesByTag: { img: ['https'] },
    allowProtocolRelative: false,
    transformTags: {
      a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer nofollow' }),
    },
  });
}

const POST_FIELDS = [
  'title', 'excerpt', 'category', 'date', 'readTime', 'coverImage', 'content', 'contentType', 'author',
] as const;

type PostFields = Partial<Record<(typeof POST_FIELDS)[number], string>>;

/** Explicit field allowlist (prevents mass assignment) + HTML sanitization. */
function pickPostFields(body: Record<string, unknown>): PostFields {
  const out: PostFields = {};
  for (const key of POST_FIELDS) {
    const v = body[key];
    if (typeof v === 'string') out[key] = v;
  }
  if (out.content !== undefined && out.contentType === 'html') {
    out.content = sanitizeBlogContent(out.content);
  }
  return out;
}

const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
};
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

// POST /api/blog/upload — admin only, multipart/form-data { file }
blog.post('/upload', requireAdmin, async (c) => {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return c.json({ error: 'Image storage is not configured' }, 503);
  }
  const form = await c.req.parseBody().catch(() => null);
  const file = form?.file;
  if (!file || typeof file === 'string') return c.json({ error: 'file is required' }, 400);

  const ext = ALLOWED_IMAGE_TYPES[file.type];
  if (!ext) return c.json({ error: 'Only JPEG, PNG, WebP or AVIF images are allowed' }, 400);
  if (file.size > MAX_UPLOAD_BYTES) return c.json({ error: 'Image must be 2 MB or smaller' }, 400);

  const blob = await put(`blog/${crypto.randomUUID()}.${ext}`, file, {
    access: 'public',
    contentType: file.type,
  });
  await logAudit(c, {
    action: 'blog.image_uploaded',
    category: 'blog',
    actorType: 'admin',
    entityType: 'blog_image',
    entityId: blob.url.split('/').pop() ?? null,
    summary: `Uploaded blog cover image (${Math.round(file.size / 1024)} KB)`,
    metadata: { contentType: file.type, sizeBytes: file.size, url: blob.url },
  });
  return c.json({ url: blob.url }, 201);
});

// GET /api/blog — public (paginated)
blog.get('/', async (c) => {
  c.header(
    'Cache-Control',
    c.req.query('_t')
      ? 'no-store'
      : 'public, max-age=0, s-maxage=15, stale-while-revalidate=45',
  );
  const { limit, offset } = parsePagination(c.req.query('page'), c.req.query('limit'));
  const posts = await db
    .select()
    .from(blogPosts)
    .orderBy(desc(blogPosts.createdAt))
    .limit(limit)
    .offset(offset);
  return c.json(posts);
});

// GET /api/blog/:slug — public (also increments view count)
blog.get('/:slug', async (c) => {
  c.header(
    'Cache-Control',
    c.req.query('_t')
      ? 'no-store'
      : 'public, max-age=0, s-maxage=15, stale-while-revalidate=45',
  );
  const slug = c.req.param('slug');
  if (!slug) return c.json({ error: 'Missing slug' }, 400);
  const [post] = await db.select().from(blogPosts).where(eq(blogPosts.slug, slug));
  if (!post) return c.json({ error: 'Not found' }, 404);
  // Increment views in the background — don't await to keep response fast
  db.update(blogPosts)
    .set({ views: sql`${blogPosts.views} + 1` })
    .where(eq(blogPosts.slug, slug))
    .execute()
    .catch(() => {});
  return c.json(post);
});

// POST /api/blog — protected
blog.post('/', requireAdmin, async (c) => {
  const body = await c.req.json<Record<string, unknown>>().catch(() => null);
  if (!body || typeof body.slug !== 'string' || !body.slug) {
    return c.json({ error: 'slug is required' }, 400);
  }
  const fields = pickPostFields(body);
  for (const required of ['title', 'excerpt', 'category', 'date', 'readTime', 'coverImage', 'content'] as const) {
    if (!fields[required]) return c.json({ error: `${required} is required` }, 400);
  }

  const [created] = await db
    .insert(blogPosts)
    .values({
      slug: body.slug,
      title: fields.title!,
      excerpt: fields.excerpt!,
      category: fields.category!,
      date: fields.date!,
      readTime: fields.readTime!,
      coverImage: fields.coverImage!,
      content: fields.content!,
      contentType: fields.contentType ?? 'markdown',
      author: fields.author ?? 'Holis Botanicals',
    })
    .returning();

  await logAudit(c, {
    action: 'blog.created',
    category: 'blog',
    actorType: 'admin',
    entityType: 'blog_post',
    entityId: created.slug,
    summary: `Published blog post "${created.title}"`,
    metadata: { slug: created.slug, category: created.category, title: created.title },
  });

  return c.json(created, 201);
});

// PUT /api/blog/:slug — protected
blog.put('/:slug', requireAdmin, async (c) => {
  const slug = c.req.param('slug');
  if (!slug) return c.json({ error: 'Missing slug' }, 400);
  const body = await c.req.json<Record<string, unknown>>().catch(() => null);
  if (!body) return c.json({ error: 'Invalid JSON body' }, 400);

  let before: Record<string, unknown> | null = null;
  try {
    const [existing] = await db.select().from(blogPosts).where(eq(blogPosts.slug, slug));
    before = (existing as unknown as Record<string, unknown>) ?? null;
  } catch {
    before = null;
  }

  const updated = await db
    .update(blogPosts)
    .set({ ...pickPostFields(body), updatedAt: new Date() })
    .where(eq(blogPosts.slug, slug))
    .returning();

  if (updated.length === 0) return c.json({ error: 'Not found' }, 404);
  await logAudit(c, {
    action: 'blog.updated',
    category: 'blog',
    actorType: 'admin',
    entityType: 'blog_post',
    entityId: slug,
    summary: `Updated blog post "${String(updated[0].title ?? slug)}"`,
    metadata: {
      changes: diffObjects(before, updated[0] as unknown as Record<string, unknown>, [
        'title', 'excerpt', 'category', 'coverImage', 'author', 'readTime',
      ]),
    },
  });
  return c.json(updated[0]);
});

// DELETE /api/blog/:slug — protected
blog.delete('/:slug', requireAdmin, async (c) => {
  const slug = c.req.param('slug');
  if (!slug) return c.json({ error: 'Missing slug' }, 400);
  const deleted = await db.delete(blogPosts).where(eq(blogPosts.slug, slug)).returning();
  if (deleted.length === 0) return c.json({ error: 'Not found' }, 404);
  await logAudit(c, {
    action: 'blog.deleted',
    category: 'blog',
    severity: 'warning',
    actorType: 'admin',
    entityType: 'blog_post',
    entityId: slug,
    summary: `Deleted blog post "${deleted[0].title}"`,
    metadata: { slug, title: deleted[0].title },
  });
  return c.json({ success: true });
});

export default blog;
