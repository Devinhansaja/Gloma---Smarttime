CREATE TYPE "public"."product_origin" AS ENUM('imported', 'local', 'branded');--> statement-breakpoint
CREATE TYPE "public"."fee_type" AS ENUM('fixed', 'percent');--> statement-breakpoint
CREATE TYPE "public"."pricing_scope" AS ENUM('global', 'category', 'supplier');--> statement-breakpoint
CREATE TABLE "listing_prices" (
	"listing_id" uuid NOT NULL,
	"variant_id" uuid NOT NULL,
	"price_cents" bigint NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "listing_prices_listing_id_variant_id_pk" PRIMARY KEY("listing_id","variant_id"),
	CONSTRAINT "listing_prices_positive" CHECK ("listing_prices"."price_cents" > 0)
);
--> statement-breakpoint
CREATE TABLE "pricing_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scope" "pricing_scope" NOT NULL,
	"category_id" uuid,
	"organization_id" uuid,
	"fee_type" "fee_type" NOT NULL,
	"fixed_cents" bigint,
	"percent_bp" integer,
	"min_fee_cents" bigint,
	"max_fee_cents" bigint,
	"note" text,
	"starts_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"created_by" uuid,
	"ended_by" uuid,
	CONSTRAINT "pricing_rules_target" CHECK (("pricing_rules"."scope" = 'global' AND "pricing_rules"."category_id" IS NULL AND "pricing_rules"."organization_id" IS NULL)
    OR ("pricing_rules"."scope" = 'category' AND "pricing_rules"."category_id" IS NOT NULL AND "pricing_rules"."organization_id" IS NULL)
    OR ("pricing_rules"."scope" = 'supplier' AND "pricing_rules"."organization_id" IS NOT NULL AND "pricing_rules"."category_id" IS NULL)),
	CONSTRAINT "pricing_rules_amount" CHECK (("pricing_rules"."fee_type" = 'fixed' AND "pricing_rules"."fixed_cents" >= 0 AND "pricing_rules"."percent_bp" IS NULL AND "pricing_rules"."min_fee_cents" IS NULL AND "pricing_rules"."max_fee_cents" IS NULL)
    OR ("pricing_rules"."fee_type" = 'percent' AND "pricing_rules"."fixed_cents" IS NULL AND "pricing_rules"."percent_bp" BETWEEN 0 AND 10000)),
	CONSTRAINT "pricing_rules_limits" CHECK ("pricing_rules"."min_fee_cents" IS NULL OR "pricing_rules"."max_fee_cents" IS NULL OR "pricing_rules"."min_fee_cents" <= "pricing_rules"."max_fee_cents"),
	CONSTRAINT "pricing_rules_ends_after_start" CHECK ("pricing_rules"."ended_at" IS NULL OR "pricing_rules"."ended_at" >= "pricing_rules"."starts_at")
);
--> statement-breakpoint
CREATE TABLE "shop_listings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"shop_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"title" text,
	"description" text,
	"featured" boolean DEFAULT false NOT NULL,
	"removed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "logo_key" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "cover_key" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "brand_color" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "contact_phone" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "contact_email" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "whatsapp" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "facebook_url" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "instagram_url" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "tiktok_url" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "return_policy" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "delivery_policy" text;--> statement-breakpoint
ALTER TABLE "product_images" ADD COLUMN "tint" text;--> statement-breakpoint
ALTER TABLE "product_variants" ADD COLUMN "recommended_cents" bigint;--> statement-breakpoint
ALTER TABLE "product_variants" ADD COLUMN "min_price_cents" bigint;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "slug" text;--> statement-breakpoint
-- Existing products get a slug from their name plus the start of their id.
UPDATE "products" SET "slug" = coalesce(nullif(left(trim(both '-' from regexp_replace(lower("name"), '[^a-z0-9]+', '-', 'g')), 60), ''), 'product') || '-' || left(replace("id"::text, '-', ''), 8);--> statement-breakpoint
ALTER TABLE "products" ALTER COLUMN "slug" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "origin" "product_origin";--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "warranty" text;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "return_policy" text;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "dispatch_days" integer;--> statement-breakpoint
ALTER TABLE "listing_prices" ADD CONSTRAINT "listing_prices_listing_id_shop_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."shop_listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_prices" ADD CONSTRAINT "listing_prices_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pricing_rules" ADD CONSTRAINT "pricing_rules_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pricing_rules" ADD CONSTRAINT "pricing_rules_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pricing_rules" ADD CONSTRAINT "pricing_rules_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pricing_rules" ADD CONSTRAINT "pricing_rules_ended_by_users_id_fk" FOREIGN KEY ("ended_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_listings" ADD CONSTRAINT "shop_listings_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_listings" ADD CONSTRAINT "shop_listings_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pricing_rules_active_uq" ON "pricing_rules" USING btree ("scope",coalesce("category_id", "organization_id", '00000000-0000-0000-0000-000000000000'::uuid)) WHERE "pricing_rules"."ended_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "shop_listings_shop_product_uq" ON "shop_listings" USING btree ("shop_id","product_id");--> statement-breakpoint
CREATE INDEX "shop_listings_product_idx" ON "shop_listings" USING btree ("product_id");--> statement-breakpoint
CREATE UNIQUE INDEX "products_slug_uq" ON "products" USING btree ("slug");--> statement-breakpoint
ALTER TABLE "shops" ADD CONSTRAINT "shops_brand_color_format" CHECK ("shops"."brand_color" IS NULL OR "shops"."brand_color" ~ '^#[0-9a-f]{6}$');--> statement-breakpoint
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_recommended_positive" CHECK ("product_variants"."recommended_cents" IS NULL OR "product_variants"."recommended_cents" > 0);--> statement-breakpoint
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_min_price_positive" CHECK ("product_variants"."min_price_cents" IS NULL OR "product_variants"."min_price_cents" > 0);--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_slug_format" CHECK ("products"."slug" ~ '^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$');--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_dispatch_days_range" CHECK ("products"."dispatch_days" IS NULL OR "products"."dispatch_days" BETWEEN 0 AND 60);