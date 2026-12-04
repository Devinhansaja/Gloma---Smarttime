CREATE TYPE "public"."admin_alert_kind" AS ENUM('sale', 'price_changed', 'order_to_approve');--> statement-breakpoint
CREATE TYPE "public"."fulfilment_source" AS ENUM('supplier', 'smarttime');--> statement-breakpoint
CREATE TABLE "admin_alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "admin_alert_kind" NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"order_id" uuid,
	"shop_id" uuid,
	"amount_cents" bigint,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "warehouses" ALTER COLUMN "organization_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "must_change_password" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "fulfilment_groups" ADD COLUMN "source" "fulfilment_source" DEFAULT 'supplier' NOT NULL;--> statement-breakpoint
ALTER TABLE "admin_alerts" ADD CONSTRAINT "admin_alerts_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_alerts" ADD CONSTRAINT "admin_alerts_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admin_alerts_created_idx" ON "admin_alerts" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "admin_alerts_unread_idx" ON "admin_alerts" USING btree ("read_at");--> statement-breakpoint
CREATE UNIQUE INDEX "warehouses_smarttime_code_uq" ON "warehouses" USING btree ("code") WHERE "warehouses"."organization_id" IS NULL;