CREATE TABLE "admin_sessions" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"admin_id" integer NOT NULL,
	"ip_address" varchar(64),
	"user_agent" varchar(500),
	"is_trusted" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"last_seen_at" timestamp DEFAULT now() NOT NULL,
	"expires_at" timestamp NOT NULL,
	"revoked_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "site_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"whatsapp_number" varchar(30) DEFAULT '2348155931140' NOT NULL,
	"support_email" varchar(255) DEFAULT 'support@holisbotanicals.com' NOT NULL,
	"sales_notification_email" varchar(255) DEFAULT 'sales@holisbotanicals.com' NOT NULL,
	"support_hours" varchar(120) DEFAULT 'Mon-Sat, 9AM-6PM WAT' NOT NULL,
	"delivery_eta_lagos" varchar(120) DEFAULT 'Same-day / 24 hours' NOT NULL,
	"delivery_eta_other" varchar(120) DEFAULT '2–4 business days' NOT NULL,
	"announcement_enabled" boolean DEFAULT false NOT NULL,
	"announcement_text" varchar(280) DEFAULT '' NOT NULL,
	"announcement_link" varchar(300) DEFAULT '' NOT NULL,
	"announcement_link_label" varchar(60) DEFAULT 'Learn more' NOT NULL,
	"announcement_starts_at" timestamp,
	"announcement_ends_at" timestamp,
	"audit_retention_days" integer DEFAULT 365 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "admins" ADD COLUMN "token_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "admin_sessions" ADD CONSTRAINT "admin_sessions_admin_id_admins_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."admins"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admin_sessions_admin_id_idx" ON "admin_sessions" USING btree ("admin_id");--> statement-breakpoint
CREATE INDEX "admin_sessions_expires_at_idx" ON "admin_sessions" USING btree ("expires_at");