# Holis Botanicals — Remediation & Hardening Implementation Plan

This document outlines a prioritized, 6-phase implementation plan to resolve the security vulnerabilities, revenue-impacting bugs, SEO/crawling issues, performance bottlenecks, compliance risks, and code-health items identified during the codebase audit.

> **Already Completed:** `robots.txt` sanitization (`public/robots.txt`, `server/routes/seo.ts`), `X-Robots-Tag` headers in `vercel.json`, `noindex` meta tags on `AdminLogin`, `AdminProfile`, and `CreateBlog`, and the sticky-`noindex` fix in `hooks/useSeoMeta.ts`.

---

## Decisions to Confirm Before Execution

Before implementing Phases 1, 2, and 4, confirm these 4 environment/architecture choices (defaults are marked **Recommended**):

1. **Object storage for blog cover image uploads (Phase 4.1):**
   - **Recommended:** **Vercel Blob** (`@vercel/blob`) — native to Vercel (`BLOB_READ_WRITE_TOKEN`).
   - Alternatives: Cloudinary or Cloudflare R2.
2. **Rate-limiting store for admin auth & public forms (Phase 2.1):**
   - **Recommended:** **Upstash Redis** (`@upstash/ratelimit` + `@upstash/redis`) — reliable across stateless Vercel serverless functions.
   - Alternative: Postgres-backed attempt/cooldown tracking in your existing Neon DB (zero new services, slightly slower per request).
3. **API deployment topology (Phases 2.1 & 3.1):**
   - **Recommended:** Strictly **Vercel** ([`api/index.ts`](api/index.ts)) — same-origin `/api/*` routing allows `sameSite: "Lax"` cookies and eliminates cross-origin CORS/CSRF exposure.
   - Alternative: Separate **Render** backend (`VITE_API_URL`) with strict `Origin` header enforcement.
4. **Payment gateway credentials (Phase 1.3):**
   - Confirm `KORAPAY_SECRET_KEY` (and `PAYAZA_WEBHOOK_SECRET`, if configured in your Payaza dashboard) can be added to `.env` and Vercel Environment Variables for server-side verification and webhook signature validation.

---

## Phase 1 — Payment, Order Integrity & Revenue-Blocking Bugs (P0)

**Goal:** Eliminate fake/underpaid orders, fix the `/thank-you` infinite render loop, fix KoraPay CTA double-insert failures, fix broken Payaza confirmation emails, and stop charging stale hardcoded prices.

### 1.1 Fix `/thank-you` Infinite Render Loop
* **[`context/AppContext.tsx`](context/AppContext.tsx#L88-L93):** Update `clearCart()` so it does not allocate a new `[]` reference when the cart is already empty:
  ```ts
  setCart((prev) => (prev.length === 0 ? prev : []));
  ```
* **[`hooks/useSendOrderNotification.ts`](hooks/useSendOrderNotification.ts):** Wrap `sendNotification` in `useCallback` (interim fix until Phase 1.4 replaces browser-side FormSubmit with server-side Resend emails).
* **[`pages/ThankYou.tsx`](pages/ThankYou.tsx#L36-L74):**
  * Add a `hasVerifiedRef = useRef(false)` guard so Payaza verification runs at most once per mount.
  * Remove client-side `sendNotification(...)` from `ThankYou.tsx` once Phase 1.4 sends confirmation emails from the server on verified payment.

### 1.2 Server-Side Authoritative Pricing & Order Creation
* **[`server/db/schema.ts`](server/db/schema.ts#L78-L96):**
  * Add `confirmationEmailSent: boolean('confirmation_email_sent').default(false).notNull()` so webhook + redirect verification never double-email a customer.
  * Add `deletedAt: timestamp('deleted_at')` for soft deletes on financial order records.
  * Add indexes on `orders(payment_reference)` and `orders(created_at)`.
* **[`server/routes/data.ts`](server/routes/data.ts#L13-L51) (`POST /api/orders`):**
  * Require structured line items (`items: Array<{ packageId: string; quantity: number }>`), customer/shipping details (`name`, `email`, `phone`, `altPhone`, `address`, `city`, `state`, `notes`), and `paymentMethod` (`'cod' | 'payaza' | 'korapay'`).
  * Validate inputs server-side (valid email, Nigerian phone format, integer `quantity` between `1` and `50`).
  * Query `prostanonePackages` and `menosetPackages` from Postgres and use shared [`utils/delivery.ts`](utils/delivery.ts) to compute authoritative `subtotal`, `totalPacks`, `itemsOrdered`, `deliveryFee`, and `totalAmount`.
  * Generate `orderId` and `paymentReference` on the server and **ignore any client-sent totals or statuses**:
    * Force `paymentStatus = 'pending'` for online payments.
    * Force `paymentStatus = 'cod_pending'` for COD.
  * Return `{ orderId, paymentReference, subtotal, deliveryFee, totalAmount, itemsOrdered }`.
* **[`hooks/useCheckout.ts`](hooks/useCheckout.ts):**
  * Replace static `ALL_PACKAGES` price lookups with live `usePackages('prostanone')` and `usePackages('menoset')` for UI totals and summaries.
  * On submit, `await POST /api/orders` first, then launch Payaza or KoraPay using the server-returned `totalAmount` and `paymentReference`.
  * Remove the duplicate `POST /api/orders` inside KoraPay `onSuccess`.
* **[`hooks/useFinalCTAForm.ts`](hooks/useFinalCTAForm.ts#L121-L253):**
  * `await POST /api/orders` once before opening KoraPay/Payaza (eliminating the `orders.order_id` `UNIQUE` constraint failure when KoraPay `onSuccess` fires).
  * In KoraPay `onSuccess`, call `POST /api/payments/verify-korapay` instead of inserting a duplicate order row.

### 1.3 Verified Payment Endpoints & Webhooks (Payaza + KoraPay)
* **Create `server/routes/payments.ts`** (mounted at `/api/payments`):
  * **`POST /api/payments/verify-payaza`** (replaces mutating [`GET /api/verify-payaza-transaction`](server/routes/data.ts#L203-L291)):
    * Query Payaza transaction verification API, check `res.ok`, and parse JSON safely.
    * Verify `txStatus === 'Completed'`, `Number(amount_received) >= existingOrder.totalAmount`, and currency `NGN`.
    * Conditionally update `orders` (`WHERE id = ... AND payment_status != 'paid'`) to `paymentStatus = 'paid'` and `checkoutStep = 'payment_completed'`, trigger server-side email + Google Sheet sync once, and return `{ status, orderId, totalAmount }`.
  * **`POST /api/payments/verify-korapay`:**
    * Query KoraPay Charge Verify API (`https://api.korapay.com/merchant/api/v1/charges/${encodeURIComponent(reference)}`) using `Authorization: Bearer ${process.env.KORAPAY_SECRET_KEY}`.
    * Verify `status === 'success'`, `Number(amount) >= existingOrder.totalAmount`, and currency `NGN`.
    * Atomically mark `paid` and trigger server-side email + Google Sheet sync once.
  * **`POST /api/payments/webhooks/korapay` & `POST /api/payments/webhooks/payaza`:**
    * Verify HMAC-SHA256 webhook signatures (`x-korapay-signature` / Payaza signature or server re-query) so orders reconcile even if the customer closes the browser before redirecting back to `/thank-you`.
* **[`pages/ThankYou.tsx`](pages/ThankYou.tsx) & [`pages/PaymentStatus.tsx`](pages/PaymentStatus.tsx):**
  * Switch verification requests from `GET /api/verify-payaza-transaction` to `POST /api/payments/verify-payaza` (and support `gateway=korapay`).

### 1.4 Move Order Emails & Google Sheets Sync Server-Side
* **[`server/utils/email.ts`](server/utils/email.ts):**
  * Add `sendOrderConfirmationEmail(order)` using the existing **Resend** client to send a **Holis Botanicals**-branded receipt (dynamically listing the ordered items, not hardcoded `"Prostanone"`) to the customer and an order alert to `SALES_NOTIFICATION_EMAIL` (`sales@holisbotanicals.com`).
* **Create `server/utils/sheets.ts`:**
  * Forward verified orders, contacts, distributors, and newsletter subscribers to server-only `process.env.SHEETS_WEBHOOK_URL` with a 5-second timeout (`AbortSignal.timeout(5000)`).
* **Remove exposed client-side `VITE_SHEETS_WEBHOOK_URL` & FormSubmit calls** from:
  * [`hooks/useSendOrderNotification.ts`](hooks/useSendOrderNotification.ts) (delete file once unused)
  * [`hooks/useCheckout.ts`](hooks/useCheckout.ts)
  * [`hooks/useFinalCTAForm.ts`](hooks/useFinalCTAForm.ts)
  * [`hooks/useContactForm.ts`](hooks/useContactForm.ts)
  * [`hooks/useDistributorForm.ts`](hooks/useDistributorForm.ts)
  * [`components/NewsletterPopup.tsx`](components/NewsletterPopup.tsx)
  * [`vite-env.d.ts`](vite-env.d.ts)

---

## Phase 2 — Security Hardening: Auth, XSS, Destructive Routes & Headers (P0/P1)

**Goal:** Protect admin authentication against brute force and SMS pumping, eliminate XSS and mass assignment, prevent accidental full-table wipes, and enforce HTTP security headers.

### 2.1 Admin Auth, OTP Attempt Caps, Cooldowns & Rate Limiting
* **[`server/db/schema.ts`](server/db/schema.ts#L3-L18):** Add `failedOtpAttempts: integer('failed_otp_attempts').default(0).notNull()` and `lastOtpSentAt: timestamp('last_otp_sent_at')` to `admins`.
* **[`server/routes/auth.ts`](server/routes/auth.ts):**
  * Add a `safeEqual(a: string, b: string)` helper that checks `bufA.length === bufB.length` before calling `crypto.timingSafeEqual`, and apply it at [`auth.ts:214`](server/routes/auth.ts#L214-L217), [`auth.ts:235`](server/routes/auth.ts#L235), [`auth.ts:310`](server/routes/auth.ts#L310-L313), and [`auth.ts:461`](server/routes/auth.ts#L461).
  * In `/verify-token`: increment `failedOtpAttempts` on an invalid OTP; at 5 failures, invalidate `verificationToken` and `loginChallenge` and return `429` forcing a fresh login. Reset to `0` on success or fresh `/login`.
  * In `/resend-code`: enforce a 60-second server-side cooldown using `lastOtpSentAt` (returning `429` with `Retry-After`) to prevent Twilio SMS toll fraud.
* **Create `server/middleware/rateLimit.ts`:** Apply rate limits to `/api/auth/login`, `/api/auth/verify-token`, `/api/auth/resend-code`, and public `POST` endpoints (`/orders`, `/contacts`, `/distributors`, `/subscribers`).
* **[`server/middleware/auth.ts`](server/middleware/auth.ts#L102-L138):** Switch cookies to `sameSite: "Lax"` if same-origin on Vercel; if cross-origin hosting is retained, enforce strict `Origin` header validation on all mutating admin routes.

### 2.2 Eliminate Full-Table Wipe Hazard on `DELETE`
* **[`server/routes/data.ts`](server/routes/data.ts#L60-L173):**
  * On `DELETE /api/orders`, `/distributors`, `/subscribers`, and `/contacts`: require a valid JSON body with either a non-empty `ids: number[]` array or explicit `{ clearAll: true }`. Return `400` if the body is missing, empty, or malformed—never default to deleting all rows.
  * Soft-delete `orders` (`SET deleted_at = NOW()`) instead of hard-deleting financial records, and filter `isNull(orders.deletedAt)` in `GET /api/orders` and `GET /api/stats`.
* **[`hooks/useAdminDashboard.ts`](hooks/useAdminDashboard.ts#L108-L120):** Pass `{ clearAll: true }` explicitly when `confirmClear === 'all'`, check `res.ok`, and show an alert on failure.

### 2.3 Fix Stored XSS, Reflected XSS & Mass Assignment
* **Install dependencies:** `dompurify` (`@types/dompurify`) and `sanitize-html` (`@types/sanitize-html`).
* **[`server/routes/blog.ts`](server/routes/blog.ts#L34-L88):**
  * Sanitize `body.content` with `sanitize-html` (allowlisting TipTap formatting tags/attributes and `https:` URLs only) on `POST` and `PUT`.
  * Replace `.set({ ...body, updatedAt: new Date() })` with an explicit field allowlist (`title`, `excerpt`, `category`, `date`, `readTime`, `coverImage`, `content`, `contentType`, `author`).
* **[`components/blog/BlogPostBody.tsx`](components/blog/BlogPostBody.tsx#L24) & [`components/blog/CreateBlogPreviewPane.tsx`](components/blog/CreateBlogPreviewPane.tsx#L57):** Sanitize HTML with `DOMPurify.sanitize(...)` before passing to `dangerouslySetInnerHTML`.
* **[`server/routes/seo.ts`](server/routes/seo.ts#L229):** Replace unescaped `${pageUrl}` with `${escUrl}`.

### 2.4 HTTP Security Headers & Scoped CSP
* **[`index.html`](index.html#L8-L9):** Remove the overly permissive `<meta http-equiv="Content-Security-Policy" ...>` tag.
* **[`vercel.json`](vercel.json):** Add global `/(.*)` HTTP response headers:
  * `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
  * `X-Content-Type-Options: nosniff`
  * `X-Frame-Options: DENY`
  * `Referrer-Policy: strict-origin-when-cross-origin`
  * `Permissions-Policy: camera=(), microphone=(), geolocation=()`
  * Scoped `Content-Security-Policy` allowlisting only `'self'`, Google Fonts (`fonts.googleapis.com`, `fonts.gstatic.com`), KoraPay (`korablobstorage.blob.core.windows.net`, `*.korapay.com`), Payaza (`*.payaza.africa`), Meta Pixel (`connect.facebook.net`, `www.facebook.com`), Vercel Analytics (`va.vercel-scripts.com`), and your image storage host.

---

## Phase 3 — Backend Consolidation & Production SEO Fixes (P1)

**Goal:** Eliminate the 3-entrypoint drift, make sitemaps and social link previews work in production, and stop trapping Googlebot/Bingbot in redirect loops.

### 3.1 Single Shared Hono App Factory
* **Create `server/createApp.ts`:** Centralize `onError`, CORS (`https://www.holisbotanicals.com`, `https://holisbotanicals.com`, `CORS_ALLOWED_ORIGINS`, `VITE_FRONTEND_URL`), and mount **all** routes once: `/auth`, `/packages`, `/packages/prostanone`, `/packages/menoset`, `/prostanone/packages`, `/menoset/packages`, `/testimonials`, `/blog`, `/payments`, `/` (`data`), and `/` (`seo`).
* **[`api/index.ts`](api/index.ts), [`server/index.ts`](server/index.ts), [`server/dev.ts`](server/dev.ts):** Import `createApp()` instead of duplicating route wiring.
* **Delete** redundant [`server/app.ts`](server/app.ts).

### 3.2 Fix Sitemaps, Edge Middleware & JSON-LD Cleanup
* **[`vercel.json`](vercel.json):** Add rewrites above the SPA catch-all:
  * `/sitemap.xml` -> `/api/sitemap.xml`
  * `/sitemap-static.xml` -> `/api/sitemap-static.xml`
  * `/sitemap-blog.xml` -> `/api/sitemap-blog.xml`
* **[`server/routes/seo.ts`](server/routes/seo.ts):** Point `sitemap.xml` index entries to `/sitemap-static.xml` and `/sitemap-blog.xml`, and remove the self-redirecting `<meta http-equiv="refresh">` and `window.location.replace(...)` from `/og/blog/:slug` (render semantic article summary HTML instead).
* **[`middleware.ts`](middleware.ts#L15-L38):** Remove `googlebot` and `bingbot` from `SOCIAL_CRAWLERS` so search engines render the full React blog article.
* **[`hooks/useSeoMeta.ts`](hooks/useSeoMeta.ts#L136-L145) & [`lib/seo.ts`](lib/seo.ts#L297-L304):** Mark injected JSON-LD `<script>` elements with `data-seo-schema="true"` and remove previous `[data-seo-schema]` scripts before injecting or on unmount.

---

## Phase 4 — Blog Uploads, Performance & Database Scalability (P1/P2)

**Goal:** Fix failing cover image uploads, reduce static asset weight from ~37 MB to <2 MB, and eliminate full-table scans.

### 4.1 Real Object-Storage Uploads for Blog Cover Images
* **[`server/routes/blog.ts`](server/routes/blog.ts):** Add admin-only `POST /api/blog/upload` accepting `multipart/form-data`, validating MIME (`image/jpeg`, `image/png`, `image/webp`, `image/avif`) and file size (<= 2 MB), uploading to Vercel Blob (or chosen provider), and returning `{ url }`.
* **[`hooks/useCreateBlogForm.ts`](hooks/useCreateBlogForm.ts#L85-L150):** Replace `FileReader.readAsDataURL` with `POST /api/blog/upload`, and add visible `saveError` feedback in the editor UI when saves fail.

### 4.2 Image Compression, Deduplication & Asset Relocation
* Move bundled images from `public/` into `assets/images/` and update imports in [`lib/index.ts`](lib/index.ts) so Vite does not duplicate imported `public/` assets into both `dist/` and `dist/assets/`.
* Compress and resize all 1.5–2.3 MB PNG/JPEG assets (`prostanone_*.png`, `menoset*.jpeg`, `Prostanone01–04.jpg`, `holis_hero.avif`) to WebP/AVIF (target <150 KB each).
* Remove the 4 duplicate `Prostanone01–04.jpg` files (byte-identical to `prostanone-about/home/science1/science2.jpg`).
* Remove unused `public/image_sequence/` (10.1 MB) and `public/content/Menoset_Website_Content-3.pdf` from `public/` so local builds never bundle them into `dist/`.

### 4.3 Database Query Optimization & Pagination
* **[`server/routes/data.ts`](server/routes/data.ts#L54-L198):**
  * Replace `SELECT *` in `GET /api/stats` with SQL `COUNT(*)` and conditional `COUNT(*) FILTER (WHERE ...)` for `paidOrders`.
  * Add `?page=&limit=` pagination (default 50, max 200) to `GET /api/orders`, `/distributors`, `/subscribers`, `/contacts`, and `/api/blog`.

### 4.4 Clean Up `index.html` Scripts
* **[`index.html`](index.html#L94-L106):** Delete the unused `<script type="importmap">` block and remove synchronous `korapay-collections.min.js` from `<head>`; dynamically inject the KoraPay script via a `lib/korapay.ts` helper only on checkout / when initiating KoraPay.

---

## Phase 5 — Compliance, Accessibility, UX & Brand Consistency (P2)

* **Compliance:**
  * Re-enable `<MenosetComplianceNotice />` in [`pages/Menoset.tsx`](pages/Menoset.tsx#L111).
  * Create `components/prostanone/ProstanoneComplianceNotice.tsx` (matching [`MenosetComplianceNotice.tsx`](components/menoset/MenosetComplianceNotice.tsx) with `NAFDAC_REG_NO`) and render it on [`pages/Prostanone.tsx`](pages/Prostanone.tsx) and [`pages/Reviews.tsx`](pages/Reviews.tsx).
  * Review and revise testimonials #6 (`"wonder drug"`, PSA/volume claims) and #7 (catheter/hospital discharge) in [`lib/constants.ts`](lib/constants.ts#L188-L212) and [`server/seed.ts`](server/seed.ts) with owner approval to reduce Meta Ad Account suspension and regulatory risk.
* **Accessibility:** Remove `maximum-scale=1, user-scalable=0` in [`index.html`](index.html#L6) to restore pinch-to-zoom.
* **404 Page:** Create `pages/NotFound.tsx` and wire `<Route path="*" element={<NotFound />} />` in [`App.tsx`](App.tsx#L287).
* **Brand Unification:** Update [`index.html`](index.html), [`lib/seo.ts`](lib/seo.ts#L12-L24) (`prostanone@gmail.com` -> `sales@holisbotanicals.com`), [`components/Footer.tsx`](components/Footer.tsx), [`components/NewsletterPopup.tsx`](components/NewsletterPopup.tsx#L132), and [`components/blog/BlogPostBody.tsx`](components/blog/BlogPostBody.tsx#L31-L44) to consistently represent **Holis Botanicals** and show category-appropriate product CTAs.

---

## Phase 6 — TypeScript Fix, Repo Cleanup & Verification (P2)

* **[`server/routes/packages.ts`](server/routes/packages.ts#L131):** Fix `TS2339` by typing `.catch((): { productId?: string } => ({}))`.
* **Repo hygiene:** Untrack `dist.tar.gz` (`git rm --cached dist.tar.gz`, add `*.tar.gz` to `.gitignore`), remove empty [`api/package.json`](api/package.json) if unused, and prune dead `localStorage` blog functions from [`lib/blogStorage.ts`](lib/blogStorage.ts) and [`lib/blogData.ts`](lib/blogData.ts) (updating [`__tests__/lib/blogStorage.test.ts`](__tests__/lib/blogStorage.test.ts)).

---

## Verification Checklist

Run and verify all checks after implementation:

1. **Type-check:** `node ./node_modules/typescript/bin/tsc --noEmit` exits `0`.
2. **Test suite:** `npm.cmd run test:run` passes 100%, including [`__tests__/pages/ThankYou.test.tsx`](__tests__/pages/ThankYou.test.tsx) without hanging, plus new tests for server-side order pricing, Payaza/KoraPay amount verification, `DELETE` safeguards, OTP attempt lockouts, and HTML sanitization.
3. **Production build:** `npm.cmd run build` succeeds with zero `public/` asset warnings and >85% reduction in `dist/` static asset weight.
4. **Database migrations:** `npm.cmd run db:generate` generates clean Drizzle SQL migrations for the new `admins` and `orders` columns and indexes before pushing to Neon.
5. **Security smoke tests:**
   * `POST /api/orders` with tampered `totalAmount: 1` and `paymentStatus: "paid"` stores the authoritative DB total with `paymentStatus: "pending"`.
   * `DELETE /api/orders` with `{}` returns `400` and deletes zero rows.
   * `GET /sitemap.xml` and `/blog/<slug>` return expected responses for both social crawlers (WhatsApp/Twitter) and search crawlers (Googlebot).
