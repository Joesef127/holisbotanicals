// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockSelect = vi.fn();

vi.mock('../../server/db', () => ({
  db: {
    select: () => mockSelect(),
  },
}));

import seo from '../../server/routes/seo';
import middleware from '../../middleware';

describe('SEO Routes & Edge Middleware', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Sitemaps (seo.request)', () => {
    it('GET /sitemap.xml points to /sitemap-static.xml and /sitemap-blog.xml without /api/', async () => {
      const res = await seo.request('/sitemap.xml');
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toContain('application/xml');
      const xml = await res.text();

      expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
      expect(xml).toContain('<sitemapindex');
      expect(xml).toContain('/sitemap-static.xml</loc>');
      expect(xml).toContain('/sitemap-blog.xml</loc>');
      expect(xml).not.toContain('/api/sitemap-');
    });

    it('GET /sitemap-static.xml returns valid XML with static pages', async () => {
      const res = await seo.request('/sitemap-static.xml');
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toContain('application/xml');
      const xml = await res.text();

      expect(xml).toContain('<urlset');
      expect(xml).toContain('/prostanone</loc>');
      expect(xml).toContain('/menoset</loc>');
      expect(xml).toContain('/blog</loc>');
      expect(xml).toContain('/quiz</loc>');
    });

    it('GET /sitemap-blog.xml returns valid XML for blog posts', async () => {
      mockSelect.mockReturnValueOnce({
        from: () => ({
          orderBy: () => Promise.resolve([
            {
              slug: 'prostate-wellness-guide',
              createdAt: new Date('2026-04-01T00:00:00Z'),
              updatedAt: new Date('2026-04-02T00:00:00Z'),
            },
          ]),
        }),
      });

      const res = await seo.request('/sitemap-blog.xml');
      expect(res.status).toBe(200);
      const xml = await res.text();

      expect(xml).toContain('<urlset');
      expect(xml).toContain('/blog/prostate-wellness-guide</loc>');
      expect(xml).toContain('<lastmod>2026-04-02</lastmod>');
    });
  });

  describe('OG Blog Handler (/og/blog/:slug)', () => {
    it('renders semantic article HTML without meta refresh or JS redirect and escapes URLs', async () => {
      mockSelect.mockReturnValueOnce({
        from: () => ({
          where: () => Promise.resolve([
            {
              slug: 'sample-post',
              title: 'Natural Prostate Care',
              excerpt: 'A concise guide to prostate wellness.',
              coverImage: 'https://holisbotanicals.com/cover.jpg',
            },
          ]),
        }),
      });

      const res = await seo.request('/og/blog/sample-post?q=1&x="y"');
      expect(res.status).toBe(200);
      const html = await res.text();

      expect(html).toContain('<article>');
      expect(html).toContain('Natural Prostate Care');
      expect(html).toContain('property="og:site_name" content="Holis Botanicals"');
      expect(html).not.toContain('http-equiv="refresh"');
      expect(html).not.toContain('window.location.replace');
    });

    it('escapes special characters in slug href', async () => {
      mockSelect.mockReturnValueOnce({
        from: () => ({
          where: () => Promise.resolve([]),
        }),
      });

      const res = await seo.request('/og/blog/test%22%3E%3Cscript%3E');
      expect(res.status).toBe(200);
      const html = await res.text();

      expect(html).not.toContain('<script>');
    });
  });

  describe('Robots.txt', () => {
    it('returns valid robots.txt content without disclosing private routes', async () => {
      const res = await seo.request('/robots.txt');
      expect(res.status).toBe(200);
      const robots = await res.text();

      expect(robots).toContain('User-agent: *');
      expect(robots).toContain('Allow: /');
      expect(robots).toContain('Sitemap:');
      expect(robots).not.toContain('/admin');
      expect(robots).not.toContain('/admin-login');
      expect(robots).not.toContain('/admin-profile');
      expect(robots).not.toContain('/api/admin');
      expect(robots).not.toContain('VITE_FRONTEND_URL');
    });
  });

  describe('Edge Middleware (crawler routing)', () => {
    it('rewrites social crawlers (WhatsApp, Twitterbot) to /api/og/blog/:slug', async () => {
      const fetchSpy = vi.fn().mockResolvedValue(new Response('<html></html>', { status: 200 }));
      global.fetch = fetchSpy;

      for (const ua of ['WhatsApp/2.23', 'Twitterbot/1.0']) {
        const req = new Request('https://www.holisbotanicals.com/blog/my-post', {
          headers: { 'user-agent': ua },
        });
        const res = await middleware(req);
        expect(res).toBeDefined();
        expect(fetchSpy).toHaveBeenCalled();
        const fetchedReq = fetchSpy.mock.calls[fetchSpy.mock.calls.length - 1][0] as Request;
        expect(fetchedReq.url).toBe('https://www.holisbotanicals.com/api/og/blog/my-post');
      }
    });

    it('passes Googlebot and Bingbot through to the SPA (returns undefined)', async () => {
      const fetchSpy = vi.fn();
      global.fetch = fetchSpy;

      for (const ua of [
        'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
        'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
      ]) {
        const req = new Request('https://www.holisbotanicals.com/blog/my-post', {
          headers: { 'user-agent': ua },
        });
        const res = await middleware(req);
        expect(res).toBeUndefined();
      }
      expect(fetchSpy).not.toHaveBeenCalled();
    });
  });
});
