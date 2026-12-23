import { pgTable, serial, varchar, integer, text, timestamp, boolean, index, jsonb } from 'drizzle-orm/pg-core';

export const admins = pgTable('admins', {
  id: serial('id').primaryKey(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),
  phone: varchar('phone', { length: 20 }),
  twoFactorEnabled: boolean('two_factor_enabled').default(false).notNull(),
  twoFactorMethod: varchar('two_factor_method', { length: 10 }), // 'email' | 'sms'
  verificationToken: varchar('verification_token', { length: 64 }),
  verificationTokenExpiresAt: timestamp('verification_token_expires_at'),
  pendingTwoFactorMethod: varchar('pending_two_factor_method', { length: 10 }), // 'email' | 'sms'
  pendingPhone: varchar('pending_phone', { length: 20 }),
  lastLoginAt: timestamp('last_login_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  loginChallenge: varchar('login_challenge', { length: 64 }),
  loginChallengeExpiresAt: timestamp('login_challenge_expires_at'),
  failedOtpAttempts: integer('failed_otp_attempts').default(0).notNull(),
  lastOtpSentAt: timestamp('last_otp_sent_at'),
  tokenVersion: integer('token_version').default(0).notNull(),
});

export const prostanonePackages = pgTable('prostanone_packages', {
  id: varchar('id', { length: 64 }).primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  containers: integer('containers').notNull().default(1),
  price: integer('price').notNull(),
  originalPrice: integer('original_price'),
  description: varchar('description', { length: 255 }).notNull(),
  subtitle: varchar('subtitle', { length: 255 }),
  savingsText: varchar('savings_text', { length: 100 }),
  deliveryText: varchar('delivery_text', { length: 255 }),
  usageNote: varchar('usage_note', { length: 255 }),
  badge: varchar('badge', { length: 50 }),
  recommendedFor: varchar('recommended_for', { length: 255 }),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const menosetPackages = pgTable('menoset_packages', {
  id: varchar('id', { length: 64 }).primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  containers: integer('containers').notNull().default(1), // Packs (1, 3, 6, 12)
  price: integer('price').notNull(),
  originalPrice: integer('original_price'),
  description: varchar('description', { length: 255 }).notNull().default(''),
  savingsText: varchar('savings_text', { length: 100 }),
  deliveryText: varchar('delivery_text', { length: 255 }),
  usageNote: varchar('usage_note', { length: 255 }),
  badge: varchar('badge', { length: 50 }),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Legacy alias for Prostanone packages
export const packages = prostanonePackages;


export const blogPosts = pgTable('blog_posts', {
  id: serial('id').primaryKey(),
  slug: varchar('slug', { length: 255 }).notNull().unique(),
  title: varchar('title', { length: 255 }).notNull(),
  excerpt: text('excerpt').notNull(),
  category: varchar('category', { length: 100 }).notNull(),
  date: varchar('date', { length: 50 }).notNull(),
  readTime: varchar('read_time', { length: 50 }).notNull(),
  coverImage: varchar('cover_image', { length: 500 }).notNull(),
  content: text('content').notNull(),
  contentType: varchar('content_type', { length: 20 }).default('markdown').notNull(),
  author: varchar('author', { length: 255 }).default('Holis Botanicals').notNull(),
  views: integer('views').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const newsletterSubscribers = pgTable('newsletter_subscribers', {
  id: serial('id').primaryKey(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  name: varchar('name', { length: 255 }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  orderId: varchar('order_id', { length: 20 }).notNull().unique(),
  name: varchar('name', { length: 255 }).notNull(),
  email: varchar('email', { length: 255 }).notNull(),
  phone: varchar('phone', { length: 50 }).notNull(),
  altPhone: varchar('alt_phone', { length: 50 }),
  shippingAddress: text('shipping_address').notNull(),
  notes: text('notes'),
  itemsOrdered: text('items_ordered').notNull(),
  deliveryFee: integer('delivery_fee').notNull().default(0),
  totalAmount: integer('total_amount').notNull(),
  paymentMethod: varchar('payment_method', { length: 100 }),
  paymentReference: varchar('payment_reference', { length: 100 }),
  paymentStatus: varchar('payment_status', { length: 50 }),
  checkoutStep: varchar('checkout_step', { length: 50 }),
  reminderSent: boolean('reminder_sent').default(false),
  confirmationEmailSent: boolean('confirmation_email_sent').default(false).notNull(),
  deletedAt: timestamp('deleted_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('orders_payment_reference_idx').on(t.paymentReference),
  index('orders_created_at_idx').on(t.createdAt),
]);

export const distributors = pgTable('distributors', {
  id: serial('id').primaryKey(),
  fullName: varchar('full_name', { length: 255 }).notNull(),
  phone: varchar('phone', { length: 50 }).notNull(),
  email: varchar('email', { length: 255 }).notNull(),
  state: varchar('state', { length: 100 }).notNull(),
  businessType: varchar('business_type', { length: 100 }),
  expectedMonthlyOrder: varchar('expected_monthly_order', { length: 100 }),
  message: text('message'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const contactMessages = pgTable('contact_messages', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  email: varchar('email', { length: 255 }).notNull(),
  message: text('message').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const testimonials = pgTable('testimonials', {
  id: serial('id').primaryKey(),
  productId: varchar('product_id', { length: 50 }).default('prostanone').notNull(),
  seedId: varchar('seed_id', { length: 100 }).unique(),
  name: varchar('name', { length: 255 }).notNull(),
  age: integer('age'),
  location: varchar('location', { length: 255 }),
  text: text('text').notNull(),
  rating: integer('rating').notNull().default(5),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  action: varchar('action', { length: 100 }).notNull(),
  category: varchar('category', { length: 50 }).notNull(),
  severity: varchar('severity', { length: 20 }).default('info').notNull(),
  actorType: varchar('actor_type', { length: 20 }).notNull(),
  actorId: varchar('actor_id', { length: 255 }),
  entityType: varchar('entity_type', { length: 50 }),
  entityId: varchar('entity_id', { length: 120 }),
  summary: text('summary').notNull(),
  metadata: jsonb('metadata').$type<Record<string, unknown> | null>(),
  ipAddress: varchar('ip_address', { length: 64 }),
  userAgent: varchar('user_agent', { length: 500 }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('audit_logs_created_at_idx').on(t.createdAt),
  index('audit_logs_category_idx').on(t.category),
  index('audit_logs_action_idx').on(t.action),
  index('audit_logs_actor_id_idx').on(t.actorId),
]);

export const adminSessions = pgTable('admin_sessions', {
  id: varchar('id', { length: 64 }).primaryKey(),
  adminId: integer('admin_id')
    .notNull()
    .references(() => admins.id, { onDelete: 'cascade' }),
  ipAddress: varchar('ip_address', { length: 64 }),
  userAgent: varchar('user_agent', { length: 500 }),
  isTrusted: boolean('is_trusted').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  lastSeenAt: timestamp('last_seen_at').defaultNow().notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  revokedAt: timestamp('revoked_at'),
}, (t) => [
  index('admin_sessions_admin_id_idx').on(t.adminId),
  index('admin_sessions_expires_at_idx').on(t.expiresAt),
]);

export const siteSettings = pgTable('site_settings', {
  id: integer('id').primaryKey().default(1),
  whatsappNumber: varchar('whatsapp_number', { length: 30 }).notNull().default('2348155931140'),
  supportEmail: varchar('support_email', { length: 255 }).notNull().default('support@holisbotanicals.com'),
  salesNotificationEmail: varchar('sales_notification_email', { length: 255 }).notNull().default('sales@holisbotanicals.com'),
  supportHours: varchar('support_hours', { length: 120 }).notNull().default('Mon-Sat, 9AM-6PM WAT'),
  deliveryEtaLagos: varchar('delivery_eta_lagos', { length: 120 }).notNull().default('Same-day / 24 hours'),
  deliveryEtaOther: varchar('delivery_eta_other', { length: 120 }).notNull().default('2–4 business days'),
  announcementEnabled: boolean('announcement_enabled').notNull().default(false),
  announcementText: varchar('announcement_text', { length: 280 }).notNull().default(''),
  announcementLink: varchar('announcement_link', { length: 300 }).notNull().default(''),
  announcementLinkLabel: varchar('announcement_link_label', { length: 60 }).notNull().default('Learn more'),
  announcementStartsAt: timestamp('announcement_starts_at'),
  announcementEndsAt: timestamp('announcement_ends_at'),
  auditRetentionDays: integer('audit_retention_days').notNull().default(365),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});