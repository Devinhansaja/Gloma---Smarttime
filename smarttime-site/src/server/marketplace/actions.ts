"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "../db/client";
import { requestCtx } from "../auth/session";
import { attempt, currentActor } from "../auth/guard";
import type { FormState } from "../auth/actions";
import { BusinessError } from "../auth/actor";
import { fieldErrors } from "../auth/validation";
import { parseLkr } from "../lib/money";
import { newKey, processShopImage, storage } from "../lib/files";
import * as svc from "./service";
import * as shop from "./shop";

/** Prices arrive as a JSON list of { variantId, price } with the price typed in rupees; converted to cents here. */
function parsePrices(fd: FormData): svc.PriceInput[] {
  let raw: unknown;
  try { raw = JSON.parse(String(fd.get("prices") ?? "[]")); } catch { raw = null; }
  if (!Array.isArray(raw) || raw.length > 100) throw new BusinessError("Set your prices again.", "invalid", "prices");
  return raw.map((x) => {
    const variantId = String((x as { variantId?: unknown }).variantId ?? "");
    const price = parseLkr(String((x as { price?: unknown }).price ?? ""));
    if (!/^[0-9a-f-]{36}$/.test(variantId)) throw new BusinessError("Set your prices again.", "invalid", "prices");
    if (!price) throw new BusinessError("Enter each price in rupees, e.g. 3500 or 3499.50.", "invalid", "prices");
    return { variantId, priceCents: price };
  });
}

const refresh = (handle?: string) => {
  revalidatePath("/seller/products");
  if (handle) revalidatePath(`/s/${handle}`, "layout");
};

export async function addListingAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await currentActor("seller.products.manage");
    await svc.addListing(await getDb(), actor, String(fd.get("shopId")), String(fd.get("productId")), parsePrices(fd), await requestCtx());
    refresh(String(fd.get("handle") ?? ""));
    return { done: true, code: "Added to your shop." };
  });
}

export async function updateListingAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await currentActor("seller.products.manage");
    await svc.updateListing(await getDb(), actor, String(fd.get("listingId")), {
      prices: parsePrices(fd),
      title: String(fd.get("title") ?? "").slice(0, 160),
      description: String(fd.get("description") ?? "").slice(0, 5000),
      featured: fd.get("featured") === "on",
    }, await requestCtx());
    refresh(String(fd.get("handle") ?? ""));
    return { done: true, code: "Saved." };
  });
}

export async function removeListingAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    await svc.removeListing(await getDb(), await currentActor("seller.products.manage"), String(fd.get("listingId")), await requestCtx());
    refresh(String(fd.get("handle") ?? ""));
  });
}

export async function saveShopSettingsAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await currentActor("seller.shop.manage");
    const keys = Object.keys(shop.shopSettingsSchema.shape) as (keyof shop.ShopSettings)[];
    const parsed = shop.shopSettingsSchema.safeParse(Object.fromEntries(keys.map((k) => [k, String(fd.get(k) ?? "")])));
    if (!parsed.success) return { error: "Check the highlighted fields.", fields: fieldErrors(parsed.error) };
    await shop.updateShopSettings(await getDb(), actor, String(fd.get("shopId")), parsed.data, await requestCtx());
    revalidatePath("/seller/shop");
    refresh(String(fd.get("handle") ?? ""));
    return { done: true };
  });
}

export async function uploadShopImageAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await currentActor("seller.shop.manage");
    const kind = fd.get("kind") === "cover" ? "cover" : "logo";
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) throw new BusinessError("Choose an image.", "invalid", "file");
    const img = await processShopImage(Buffer.from(await file.arrayBuffer()), kind);
    const key = newKey("shops", "webp");
    await storage.put(key, img.data);
    let old: string | null;
    try { old = await shop.setShopImage(await getDb(), actor, String(fd.get("shopId")), kind, key, await requestCtx()); }
    catch (e) { await storage.remove(key); throw e; }
    if (old) await storage.remove(old);
    revalidatePath("/seller/shop");
    refresh(String(fd.get("handle") ?? ""));
    return { done: true };
  });
}

export async function removeShopImageAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await currentActor("seller.shop.manage");
    const kind = fd.get("kind") === "cover" ? "cover" : "logo";
    const old = await shop.setShopImage(await getDb(), actor, String(fd.get("shopId")), kind, null, await requestCtx());
    if (old) await storage.remove(old);
    revalidatePath("/seller/shop");
    refresh(String(fd.get("handle") ?? ""));
  });
}
