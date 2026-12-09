import { describe, it, expect } from 'vitest';
import {
  generateSlug,
  calculateReadTime,
} from '../../lib/blogStorage';

describe('blogStorage Utilities', () => {
  describe('generateSlug', () => {
    it('should convert title to URL-safe slug', () => {
      const slug = generateSlug('Prostate Health Tips');
      // Slug should start with the title but have a hash appended
      expect(slug).toMatch(/^prostate-health-tips-[a-z0-9]+$/);
    });

    it('should handle special characters', () => {
      const slug = generateSlug('How to Stay Healthy & Strong!');
      expect(slug).not.toContain('&');
      expect(slug).not.toContain('!');
      expect(slug).toMatch(/^[a-z0-9-]+$/);
    });

    it('should remove leading/trailing spaces', () => {
      const slug = generateSlug('  Health Tips  ');
      // Should produce health-tips-<hash>
      expect(slug).toMatch(/^health-tips-[a-z0-9]+$/);
    });

    it('should handle multiple consecutive spaces', () => {
      const slug = generateSlug('Prostate    Health    Guide');
      // Should not have double hyphens
      expect(slug).not.toContain('--');
    });

    it('should handle uppercase letters', () => {
      const slug = generateSlug('PROSTATE HEALTH TIPS');
      // Should be lowercase and match pattern with hash
      expect(slug).toMatch(/^[a-z0-9-]+$/);
      expect(slug).toMatch(/^prostate-health-tips-/);
    });

    it('should handle numbers', () => {
      const slug = generateSlug('Top 10 Prostate Supplements');
      // Should include 10 in the base part before hash
      expect(slug).toMatch(/^top-10-prostate-supplements-[a-z0-9]+$/);
    });

    it('should append a hash for uniqueness', () => {
      const slug = generateSlug('Same Title');
      // Should have the format: lowercase-with-dashes-hash
      expect(slug).toMatch(/^same-title-[a-z0-9]+$/);
    });

    it('should have consistent format with hash appended', async () => {
      const slug1 = generateSlug('Test Title');
      // Add a small delay to get different timestamp
      await new Promise(resolve => setTimeout(resolve, 1));
      const slug2 = generateSlug('Test Title');
      // Both should match the pattern
      expect(slug1).toMatch(/^test-title-[a-z0-9]+$/);
      expect(slug2).toMatch(/^test-title-[a-z0-9]+$/);
      expect(slug1).toMatch(/^[a-z0-9-]+$/);
      expect(slug2).toMatch(/^[a-z0-9-]+$/);
    });
  });

  describe('calculateReadTime', () => {
    it('should calculate read time for short articles (< 1 min)', () => {
      const shortText = 'This is a very short article.'.repeat(5);
      const readTime = calculateReadTime(shortText);
      expect(readTime).toBe('1 min read');
    });

    it('should calculate read time for medium articles', () => {
      // Average reader reads ~200 words per minute
      const mediumText = 'word '.repeat(500); // ~500 words
      const readTime = calculateReadTime(mediumText);
      // Should be 2-3 minutes
      expect(readTime).toMatch(/^[2-3] min read$/);
    });

    it('should calculate read time for long articles', () => {
      const longText = 'word '.repeat(2000); // ~2000 words
      const readTime = calculateReadTime(longText);
      // Should be 9-11 minutes at 200 words/min
      expect(readTime).toMatch(/^(9|10|11) min read$/);
    });

    it('should return 1 for empty text', () => {
      const readTime = calculateReadTime('');
      expect(readTime).toBe('1 min read');
    });

    it('should handle HTML content', () => {
      const htmlContent = '<p>This is a paragraph.</p>'.repeat(20);
      const readTime = calculateReadTime(htmlContent);
      expect(readTime).toMatch(/^\d+ min read$/);
    });

    it('should round up to nearest minute', () => {
      const text = 'word '.repeat(220); // ~220 words = 1.1 minutes (rounds up to 2)
      const readTime = calculateReadTime(text);
      expect(readTime).toBe('2 min read');
    });
  });
});
