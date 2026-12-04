CREATE TYPE "public"."fulfilment_status" AS ENUM('pending', 'stock_reserved', 'processing', 'packed', 'ready_for_dispatch', 'dispatched', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."order_status" AS ENUM('draft', 'pending_confirmation', 'confirmed', 'stock_reserved', 'processing', 'packed', 'ready_for_dispatch', 'dispatched', 'in_transit', 'out_for_delivery', 'delivered', 'completed', 'cancelled', 'on_hold', 'out_of_stock', 'delivery_failed', 'return_requested', 'returning', 'returned', 'refunded');--> statement-breakpoint
CREATE TYPE "public"."payment_method" AS ENUM('cod');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('pending_payment', 'authorized', 'paid', 'failed', 'refunded', 'partially_refunded', 'cod_awaiting_collection', 'cod_collected', 'cod_reconciled');--> statement-breakpoint
CREATE TYPE "public"."reservation_status" AS ENUM('active', 'released', 'consumed');--> statement-breakpoint
CREATE TYPE "public"."sales_channel" AS ENUM('marketplace', 'shop', 'facebook', 'whatsapp', 'instagram', 'tiktok', 'phone', 'offline');--> statement-breakpoint
ALTER TYPE "public"."movement_reason" ADD VALUE 'dispatch';--> statement-breakpoint
CREATE TABLE "fulfilment_groups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"status" "fulfilment_status" DEFAULT 'pending' NOT NULL,
	"cod_amount_cents" bigint NOT NULL,
	"due_by" timestamp with time zone,
	"reserved_at" timestamp with time zone,
	"picking_at" timestamp with time zone,
	"packed_at" timestamp with time zone,
	"ready_at" timestamp with time zone,
	"dispatched_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fulfilment_groups_cod" CHECK ("fulfilment_groups"."cod_amount_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "order_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"order_id" uuid NOT NULL,
	"group_id" uuid,
	"type" text NOT NULL,
	"from_status" text,
	"to_status" text,
	"actor_user_id" uuid,
	"note" text,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "order_financials" (
	"order_id" uuid PRIMARY KEY NOT NULL,
	"sales_cents" bigint NOT NULL,
	"supplier_cost_cents" bigint NOT NULL,
	"platform_margin_cents" bigint NOT NULL,
	"retail_margin_cents" bigint NOT NULL,
	"delivery_cost_cents" bigint NOT NULL,
	"delivery_charge_cents" bigint NOT NULL,
	"seller_gross_cents" bigint NOT NULL,
	"seller_estimated_cents" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "order_financials_split" CHECK ("order_financials"."sales_cents" = "order_financials"."supplier_cost_cents" + "order_financials"."platform_margin_cents" + "order_financials"."retail_margin_cents" + "order_financials"."seller_gross_cents")
);
--> statement-breakpoint
CREATE TABLE "order_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"group_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"variant_id" uuid NOT NULL,
	"listing_id" uuid,
	"product_name" text NOT NULL,
	"option_label" text DEFAULT '' NOT NULL,
	"sku" text NOT NULL,
	"qty" integer NOT NULL,
	"unit_price_cents" bigint NOT NULL,
	"unit_cost_cents" bigint NOT NULL,
	"unit_smart_cents" bigint NOT NULL,
	"pricing_rule_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "order_items_qty" CHECK ("order_items"."qty" BETWEEN 1 AND 100),
	CONSTRAINT "order_items_prices" CHECK ("order_items"."unit_cost_cents" > 0 AND "order_items"."unit_smart_cents" >= "order_items"."unit_cost_cents" AND "order_items"."unit_price_cents" >= "order_items"."unit_smart_cents")
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" text NOT NULL,
	"shop_id" uuid,
	"channel" "sales_channel" NOT NULL,
	"status" "order_status" NOT NULL,
	"held_from" "order_status",
	"payment_method" "payment_method" DEFAULT 'cod' NOT NULL,
	"payment_status" "payment_status" NOT NULL,
	"customer_name" text NOT NULL,
	"customer_phone" text NOT NULL,
	"customer_phone2" text,
	"address" text NOT NULL,
	"city" text NOT NULL,
	"district" text NOT NULL,
	"postal_code" text,
	"delivery_instructions" text,
	"seller_note" text,
	"items_cents" bigint NOT NULL,
	"delivery_charge_cents" bigint NOT NULL,
	"total_cents" bigint NOT NULL,
	"cod_amount_cents" bigint NOT NULL,
	"idempotency_key" text NOT NULL,
	"access_token_hash" text NOT NULL,
	"created_by" uuid,
	"cancel_reason" text,
	"hold_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"confirmed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "orders_idempotency_uq" UNIQUE NULLS NOT DISTINCT("idempotency_key","shop_id"),
	CONSTRAINT "orders_reference_format" CHECK ("orders"."reference" ~ '^ST-[0-9A-Z]{8}$'),
	CONSTRAINT "orders_channel_shop" CHECK (("orders"."channel" = 'marketplace') = ("orders"."shop_id" IS NULL)),
	CONSTRAINT "orders_amounts" CHECK ("orders"."items_cents" > 0 AND "orders"."delivery_charge_cents" >= 0 AND "orders"."total_cents" = "orders"."items_cents" + "orders"."delivery_charge_cents" AND "orders"."cod_amount_cents" BETWEEN 0 AND "orders"."total_cents"),
	CONSTRAINT "orders_held_from" CHECK (("orders"."status" = 'on_hold') = ("orders"."held_from" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "platform_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stock_reservations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_item_id" uuid NOT NULL,
	"variant_id" uuid NOT NULL,
	"warehouse_id" uuid NOT NULL,
	"qty" integer NOT NULL,
	"status" "reservation_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	CONSTRAINT "stock_reservations_qty" CHECK ("stock_reservations"."qty" > 0),
	CONSTRAINT "stock_reservations_closed" CHECK (("stock_reservations"."status" = 'active') = ("stock_reservations"."closed_at" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "fulfilment_groups" ADD CONSTRAINT "fulfilment_groups_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fulfilment_groups" ADD CONSTRAINT "fulfilment_groups_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_events" ADD CONSTRAINT "order_events_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_events" ADD CONSTRAINT "order_events_group_id_fulfilment_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."fulfilment_groups"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_events" ADD CONSTRAINT "order_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_financials" ADD CONSTRAINT "order_financials_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_group_id_fulfilment_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."fulfilment_groups"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_listing_id_shop_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."shop_listings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_pricing_rule_id_pricing_rules_id_fk" FOREIGN KEY ("pricing_rule_id") REFERENCES "public"."pricing_rules"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_settings" ADD CONSTRAINT "platform_settings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_reservations" ADD CONSTRAINT "stock_reservations_order_item_id_order_items_id_fk" FOREIGN KEY ("order_item_id") REFERENCES "public"."order_items"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_reservations" ADD CONSTRAINT "stock_reservations_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_reservations" ADD CONSTRAINT "stock_reservations_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "fulfilment_groups_order_org_uq" ON "fulfilment_groups" USING btree ("order_id","organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "fulfilment_groups_order_no_uq" ON "fulfilment_groups" USING btree ("order_id","number");--> statement-breakpoint
CREATE INDEX "fulfilment_groups_queue_idx" ON "fulfilment_groups" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX "order_events_order_idx" ON "order_events" USING btree ("order_id","id");--> statement-breakpoint
CREATE INDEX "order_items_order_idx" ON "order_items" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "order_items_variant_idx" ON "order_items" USING btree ("variant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "orders_reference_uq" ON "orders" USING btree ("reference");--> statement-breakpoint
CREATE INDEX "orders_shop_idx" ON "orders" USING btree ("shop_id","created_at");--> statement-breakpoint
CREATE INDEX "orders_status_idx" ON "orders" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "orders_token_idx" ON "orders" USING btree ("access_token_hash");--> statement-breakpoint
CREATE INDEX "stock_reservations_item_idx" ON "stock_reservations" USING btree ("order_item_id");--> statement-breakpoint
CREATE INDEX "stock_reservations_active_idx" ON "stock_reservations" USING btree ("variant_id","warehouse_id") WHERE "stock_reservations"."status" = 'active';