/** Turns sellable products into what the store pages render (src/store/item.ts). Server-only. */
import type { StoreItem } from "@/store/item";
import type { Sellable } from "./service";

const toRs = (cents: number) => cents / 100;

/** First paragraph becomes the summary; following lines (bullets or not) become the numbered details. */
export function splitDescription(text: string) {
  const paras = text.replace(/\r\n/g, "\n").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const first = paras[0] ?? "";
  const lines = [first.split("\n").slice(1), ...paras.slice(1).map((p) => p.split("\n"))].flat()
    .map((l) => l.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, "").trim()).filter(Boolean);
  const blurb = first.split("\n")[0];
  return { blurb: blurb.length > 240 ? `${blurb.slice(0, 237).trimEnd()}…` : blurb, details: lines.slice(0, 12) };
}

export const shortNo = (productId: string) => productId.replace(/-/g, "").slice(0, 6).toUpperCase();

/**
 * @param priceOf the selling price of a variant in cents (seller's price in a shop, suggested retail on /shop)
 * @param withSmart include Smart Prices: only for signed-in sellers, never for shoppers
 */
export function toStoreItem(p: Sellable, opts: {
  priceOf: (variantId: string) => number; href: string; withSmart: boolean;
  shop?: { handle: string; name: string }; title?: string | null; description?: string | null;
}): StoreItem {
  const variants = p.variants.map((v) => ({
    id: v.id, label: v.optionLabel || "Standard", price: toRs(opts.priceOf(v.id)), stock: Math.max(0, v.stock),
    ...(opts.withSmart && v.smartCents !== null ? { smart: toRs(v.smartCents) } : {}),
  }));
  const cheapest = variants.reduce((a, v) => (v.price < a.price ? v : a), variants[0]);
  const originalCents = p.variants.find((v) => v.id === cheapest.id)?.originalCents ?? null;
  const original = originalCents !== null && toRs(originalCents) > cheapest.price ? toRs(originalCents) : undefined;
  const description = opts.description?.trim() || p.description;
  const { blurb, details } = splitDescription(description);
  const cover = p.images[0];
  const images = p.images.map((i) => ({ base: `/media/products/${i.id}`, w: i.width, h: i.height }));
  return {
    id: p.id, slug: p.slug, href: opts.href, no: shortNo(p.id),
    name: opts.title?.trim() || p.name, blurb, details, description,
    category: p.categorySlug ?? "", categoryLabel: p.categoryName ?? "Other", origin: p.origin, brand: p.brand,
    price: cheapest.price, ...(original !== undefined ? { original } : {}), ...(opts.withSmart && cheapest.smart !== undefined ? { smart: cheapest.smart } : {}),
    stock: variants.reduce((s, v) => s + v.stock, 0),
    warranty: p.warranty, returnPolicy: p.returnPolicy, dispatchDays: p.dispatchDays,
    tint: cover?.tint ?? "#eceae4",
    img: cover ? `/media/products/${cover.id}` : "",
    ratio: cover ? cover.width / cover.height : 1,
    images, variants, ...(opts.shop ? { shop: opts.shop } : {}),
  };
}
