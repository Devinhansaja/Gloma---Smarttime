/** Storefront settings a seller manages: name, description, logo, cover, colour, contacts, social links, policies. */
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/open";
import { shops } from "../db/schema";
import { audit, type Ctx } from "../auth/service";
import { BusinessError, type Actor } from "../auth/actor";
import { AccessDenied, canAccessShop } from "../auth/rbac";

const phone = z.string().trim().regex(/^(?:\+94|0)\d{9}$/, "Use a Sri Lankan number like 0771234567 or +94771234567.").or(z.literal(""));
/** Only links to the named site, over https, so a shop page can't be used to send people elsewhere. */
const social = (host: string, label: string) => z.string().trim().max(200).refine((v) => {
  if (!v) return true;
  try { const u = new URL(v); return u.protocol === "https:" && (u.hostname === host || u.hostname.endsWith(`.${host}`)); } catch { return false; }
}, `Paste the full ${label} link, starting with https://${host === "tiktok.com" ? "www." : ""}${host}/`);

export const shopSettingsSchema = z.object({
  name: z.string().trim().min(2, "Shop name needs at least 2 characters.").max(80),
  description: z.string().trim().max(600, "Keep the description under 600 characters."),
  brandColor: z.string().trim().toLowerCase().regex(/^#[0-9a-f]{6}$/, "Pick a colour.").or(z.literal("")),
  contactPhone: phone,
  whatsapp: phone,
  contactEmail: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254).or(z.literal("")),
  facebookUrl: social("facebook.com", "Facebook"),
  instagramUrl: social("instagram.com", "Instagram"),
  tiktokUrl: social("tiktok.com", "TikTok"),
  returnPolicy: z.string().trim().max(2000),
  deliveryPolicy: z.string().trim().max(2000),
});
export type ShopSettings = z.infer<typeof shopSettingsSchema>;

async function ownShop(db: Db, actor: Actor, shopId: string) {
  if (!canAccessShop(actor.grants, shopId, "seller.shop.manage")) throw new AccessDenied();
  const [s] = await db.select().from(shops).where(eq(shops.id, shopId));
  if (!s) throw new AccessDenied();
  if (s.status === "suspended" || s.status === "closed") throw new BusinessError("This shop can't be changed while it is suspended or closed.", "shop_locked");
  return s;
}

export async function updateShopSettings(db: Db, actor: Actor, shopId: string, input: ShopSettings, ctx: Ctx) {
  await ownShop(db, actor, shopId);
  const v = shopSettingsSchema.parse(input);
  const n = (s: string) => s || null;
  await db.update(shops).set({
    name: v.name, description: n(v.description), brandColor: n(v.brandColor), contactPhone: n(v.contactPhone), whatsapp: n(v.whatsapp),
    contactEmail: n(v.contactEmail), facebookUrl: n(v.facebookUrl), instagramUrl: n(v.instagramUrl), tiktokUrl: n(v.tiktokUrl),
    returnPolicy: n(v.returnPolicy), deliveryPolicy: n(v.deliveryPolicy), updatedAt: ctx.now ?? new Date(),
  }).where(eq(shops.id, shopId));
  await audit(db, ctx, "shop.settings_updated", { actor: actor.userId, targetType: "shop", targetId: shopId });
}

/** Replaces the logo or cover. Returns the old storage key so the caller can delete the file. */
export async function setShopImage(db: Db, actor: Actor, shopId: string, kind: "logo" | "cover", key: string | null, ctx: Ctx) {
  const s = await ownShop(db, actor, shopId);
  const old = kind === "logo" ? s.logoKey : s.coverKey;
  await db.update(shops).set(kind === "logo" ? { logoKey: key, updatedAt: ctx.now ?? new Date() } : { coverKey: key, updatedAt: ctx.now ?? new Date() }).where(eq(shops.id, shopId));
  await audit(db, ctx, `shop.${kind}_${key ? "set" : "removed"}`, { actor: actor.userId, targetType: "shop", targetId: shopId });
  return old;
}

/** Shop logo/cover: public once the shop is approved; before that only the shop's seller. */
export async function shopImageFor(db: Db, actor: Actor | null, shopId: string, kind: "logo" | "cover") {
  const [s] = await db.select().from(shops).where(eq(shops.id, shopId));
  if (!s) return null;
  const key = kind === "logo" ? s.logoKey : s.coverKey;
  if (!key) return null;
  if (s.status === "approved" || (actor && canAccessShop(actor.grants, shopId, "seller.access"))) return { key, public: s.status === "approved" };
  return null;
}
