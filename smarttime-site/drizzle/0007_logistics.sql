CREATE TYPE "public"."courier_event_source" AS ENUM('manual', 'csv', 'sandbox', 'system');--> statement-breakpoint
CREATE TYPE "public"."courier_kind" AS ENUM('manual', 'sandbox');--> statement-breakpoint
CREATE TYPE "public"."shipment_status" AS ENUM('booked', 'dispatched', 'in_transit', 'out_for_delivery', 'delivered', 'failed_attempt', 'returning', 'cancelled');--> statement-breakpoint
ALTER TYPE "public"."fulfilment_status" ADD VALUE 'in_transit';--> statement-breakpoint
ALTER TYPE "public"."fulfilment_status" ADD VALUE 'out_for_delivery';--> statement-breakpoint
ALTER TYPE "public"."fulfilment_status" ADD VALUE 'delivered';--> statement-breakpoint
ALTER TYPE "public"."fulfilment_status" ADD VALUE 'delivery_failed';--> statement-breakpoint
ALTER TYPE "public"."fulfilment_status" ADD VALUE 'returning';--> statement-breakpoint
CREATE TABLE "courier_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"shipment_id" uuid NOT NULL,
	"status" "shipment_status" NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"location" text,
	"note" text,
	"source" "courier_event_source" NOT NULL,
	"dedupe_key" text NOT NULL,
	"applied" boolean NOT NULL,
	"actor_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "courier_providers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"kind" "courier_kind" DEFAULT 'manual' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"tracking_url" text,
	"phone" text,
	"note" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "courier_providers_code" CHECK ("courier_providers"."code" ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
	CONSTRAINT "courier_providers_url" CHECK ("courier_providers"."tracking_url" IS NULL OR ("courier_providers"."tracking_url" ~ '^https://[^[:space:]]+$' AND position('{tracking}' in "courier_providers"."tracking_url") > 0))
);
--> statement-breakpoint
CREATE TABLE "shipments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"group_id" uuid NOT NULL,
	"provider_id" uuid NOT NULL,
	"tracking_number" text NOT NULL,
	"status" "shipment_status" DEFAULT 'booked' NOT NULL,
	"cod_amount_cents" bigint NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"received_by" text,
	"booked_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"dispatched_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"last_event_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancel_reason" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shipments_tracking" CHECK ("shipments"."tracking_number" ~ '^[A-Z0-9][A-Z0-9-]{3,39}$'),
	CONSTRAINT "shipments_cod" CHECK ("shipments"."cod_amount_cents" >= 0),
	CONSTRAINT "shipments_attempts" CHECK ("shipments"."attempts" >= 0),
	CONSTRAINT "shipments_cancelled" CHECK (("shipments"."status" = 'cancelled') = ("shipments"."cancelled_at" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "fulfilment_groups" ADD COLUMN "delivered_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "courier_events" ADD CONSTRAINT "courier_events_shipment_id_shipments_id_fk" FOREIGN KEY ("shipment_id") REFERENCES "public"."shipments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courier_events" ADD CONSTRAINT "courier_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courier_providers" ADD CONSTRAINT "courier_providers_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_group_id_fulfilment_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."fulfilment_groups"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_provider_id_courier_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."courier_providers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_booked_by_users_id_fk" FOREIGN KEY ("booked_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "courier_events_dedupe_uq" ON "courier_events" USING btree ("shipment_id","dedupe_key");--> statement-breakpoint
CREATE INDEX "courier_events_shipment_idx" ON "courier_events" USING btree ("shipment_id","occurred_at");--> statement-breakpoint
CREATE UNIQUE INDEX "courier_providers_code_uq" ON "courier_providers" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "shipments_live_group_uq" ON "shipments" USING btree ("group_id") WHERE "shipments"."status" <> 'cancelled';--> statement-breakpoint
CREATE UNIQUE INDEX "shipments_tracking_uq" ON "shipments" USING btree ("provider_id","tracking_number") WHERE "shipments"."status" <> 'cancelled';--> statement-breakpoint
CREATE INDEX "shipments_status_idx" ON "shipments" USING btree ("status","provider_id");