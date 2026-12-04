ALTER TABLE "product_variants" ADD COLUMN "smart_cents" bigint;--> statement-breakpoint
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_smart_positive" CHECK ("product_variants"."smart_cents" IS NULL OR "product_variants"."smart_cents" > 0);--> statement-breakpoint
-- Keep today's prices: variants of products already on sale get the price the active global margin rule gave them.
-- From now on an admin sets the company price per variant when approving a product.
UPDATE "product_variants" v SET "smart_cents" = v."cost_cents" + CASE
    WHEN r."fee_type" = 'fixed' THEN coalesce(r."fixed_cents", 0)
    ELSE least(greatest((v."cost_cents" * coalesce(r."percent_bp", 0) + 5000) / 10000, coalesce(r."min_fee_cents", 0)), coalesce(r."max_fee_cents", 9223372036854775807))
  END
FROM "pricing_rules" r, "products" p
WHERE r."scope" = 'global' AND r."ended_at" IS NULL AND p."id" = v."product_id" AND p."status" = 'approved' AND v."smart_cents" IS NULL;
