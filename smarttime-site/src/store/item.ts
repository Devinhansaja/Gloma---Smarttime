/**
 * What the store pages show for one product: built on the server from the database (src/server/marketplace/views.ts).
 * Amounts are rupees for display only; the server re-prices everything when an order is placed.
 * `smart` (the seller's acquisition price) is only filled in for signed-in sellers, never for shoppers.
 */
import type { Origin } from "./data";

export type StoreVariant = { id: string; label: string; price: number; stock: number; smart?: number };

export type StoreItem = {
  id: string; // product id
  slug: string;
  href: string; // /shop/[slug] or /s/[handle]/[slug]
  no: string; // short reference shown on cards
  name: string;
  blurb: string;
  details: string[];
  description: string;
  category: string; // category slug
  categoryLabel: string;
  origin: Origin | null;
  brand: string | null;
  price: number; // lowest variant price
  smart?: number; // lowest variant Smart Price (sellers only)
  original?: number; // that variant's original price, shown struck through; only when above `price`
  stock: number;
  warranty: string | null;
  returnPolicy: string | null;
  dispatchDays: number | null;
  tint: string;
  img: string; // photo base path: `${img}.webp` (1200 px) and `${img}-sm.webp` (600 px)
  ratio: number;
  images: { base: string; w: number; h: number }[];
  variants: StoreVariant[];
  shop?: { handle: string; name: string };
};

/** "Rs 1,450" or "Rs 1,450.50" */
export const rs = (n: number) => `Rs ${n.toLocaleString("en-LK", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;

export const marginPct = (sell: number, smart: number) => (sell > 0 ? Math.round(((sell - smart) / sell) * 100) : 0);
