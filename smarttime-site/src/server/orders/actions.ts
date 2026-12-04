"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "../db/client";
import { requestCtx } from "../auth/session";
import { attempt, currentActor } from "../auth/guard";
import type { FormState } from "../auth/actions";
import { BusinessError } from "../auth/actor";
import { rateLimit } from "../auth/service";
import { fieldErrors } from "../auth/validation";
import { parseLkr } from "../lib/money";
import { encryptionKey } from "../env";
import * as svc from "./service";
import { customerSchema, idempotencyKey, manualSchema } from "./validation";
import type { GroupAction } from "./machine";

/** A cart line as the browser has it: shop handle (or null), variant, quantity and the price it showed, in rupees. */
type BrowserLine = { shop: string | null; variantId: string; qty: number; price?: number };
export type QuoteLine = { shop: string | null; variantId: string; ok: boolean; problem: svc.PricedLine["problem"]; price: number | null; available: number };
export type CheckoutState = FormState & { cart?: QuoteLine[]; next?: string };

function readLines(raw: unknown): svc.CartLineInput[] {
  if (!Array.isArray(raw) || raw.length > 50) throw new BusinessError("Your cart couldn't be read. Refresh the page and try again.", "invalid");
  return raw.map((x: BrowserLine) => ({
    shop: typeof x?.shop === "string" ? x.shop : null,
    variantId: String(x?.variantId ?? ""),
    qty: Number(x?.qty),
    shownCents: typeof x?.price === "number" ? parseLkr(x.price.toFixed(2)) ?? undefined : undefined,
  }));
}

const toQuote = (l: svc.PricedLine): QuoteLine => ({ shop: l.shop, variantId: l.variantId, ok: l.ok, problem: l.problem, price: l.priceCents === null ? null : l.priceCents / 100, available: l.available });

/** Current price and stock for the cart's lines, so the checkout shows what the order will really cost. */
export async function quoteCartAction(lines: BrowserLine[]): Promise<QuoteLine[]> {
  try {
    const db = await getDb();
    const ctx = await requestCtx();
    if (!(await rateLimit(db, `quote:ip:${ctx.ip ?? "?"}`, 120, 3600_000))) return [];
    return (await svc.priceLines(db, readLines(lines).map(({ shownCents: _, ...l }) => l))).map(toQuote);
  } catch { return []; }
}

export async function placeOrderAction(_: CheckoutState, fd: FormData): Promise<CheckoutState> {
  const db = await getDb();
  const ctx = await requestCtx();
  if (!(await rateLimit(db, `checkout:ip:${ctx.ip ?? "?"}`, 20, 3600_000))) return { error: "Too many orders from this network. Please try again later." };
  const customer = customerSchema.safeParse(Object.fromEntries(["customerName", "customerPhone", "customerPhone2", "address", "city", "district", "postalCode", "deliveryInstructions"].map((k) => [k, String(fd.get(k) ?? "")])));
  if (!customer.success) return { error: "Check the highlighted fields.", fields: fieldErrors(customer.error) };
  const key = idempotencyKey.safeParse(String(fd.get("idempotencyKey") ?? ""));
  if (!key.success) return { error: "Refresh the page and try again." };
  try {
    let lines: svc.CartLineInput[];
    try { lines = readLines(JSON.parse(String(fd.get("lines") ?? "[]"))); } catch (e) { if (e instanceof BusinessError) throw e; throw new BusinessError("Your cart couldn't be read. Refresh the page and try again.", "invalid"); }
    const r = await svc.placeCheckout(db, { lines, customer: customer.data, idempotencyKey: key.data }, encryptionKey(), ctx);
    return { done: true, next: `/orders/${r.key}` };
  } catch (e) {
    if (e instanceof svc.CartChanged) return { error: e.message, code: e.code, cart: e.lines.map(toQuote) };
    if (e instanceof BusinessError) return { error: e.message, code: e.code };
    console.error("[checkout]", e);
    return { error: "Something went wrong and the order was not placed. Please try again." };
  }
}

const sellerPaths = (orderId?: string) => {
  revalidatePath("/seller/orders");
  if (orderId) revalidatePath(`/seller/orders/${orderId}`);
  revalidatePath("/admin/orders", "layout");
  revalidatePath("/supplier/orders", "layout");
};

export async function manualOrderAction(_: FormState, fd: FormData): Promise<FormState & { next?: string }> {
  return attempt(async () => {
    const actor = await currentActor("seller.orders.manage");
    const parsed = manualSchema.safeParse(Object.fromEntries(["customerName", "customerPhone", "customerPhone2", "address", "city", "district", "postalCode", "deliveryInstructions", "channel", "sellerNote", "idempotencyKey"].map((k) => [k, String(fd.get(k) ?? "")])));
    if (!parsed.success) return { error: "Check the highlighted fields.", fields: fieldErrors(parsed.error) };
    let raw: unknown;
    try { raw = JSON.parse(String(fd.get("lines") ?? "[]")); } catch { raw = null; }
    if (!Array.isArray(raw) || raw.length > 20) throw new BusinessError("Add the products again.", "invalid", "lines");
    const lines = raw.map((x: { variantId?: unknown; qty?: unknown; price?: unknown }) => {
      const priceCents = parseLkr(String(x?.price ?? ""));
      if (!priceCents) throw new BusinessError("Enter each selling price in rupees, e.g. 3500.", "invalid", "lines");
      return { variantId: String(x?.variantId ?? ""), qty: Number(x?.qty), priceCents };
    });
    const { idempotencyKey: key, channel, sellerNote, ...customer } = parsed.data;
    const o = await svc.createManualOrder(await getDb(), actor, String(fd.get("shopId")), { channel, customer, sellerNote, idempotencyKey: key, lines }, encryptionKey(), await requestCtx());
    sellerPaths(o.id);
    return { done: true, next: `/seller/orders/${o.id}?created=1` };
  });
}

export async function orderAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await currentActor();
    const db = await getDb();
    const ctx = await requestCtx();
    const id = String(fd.get("orderId") ?? "");
    const reason = String(fd.get("reason") ?? "");
    const op = String(fd.get("op") ?? "");
    if (op === "confirm") {
      // source_<groupId> = supplier | smarttime: who ships each parcel, chosen by Smarttime staff when approving.
      const sources: Record<string, svc.Source> = {};
      for (const [k, v] of fd.entries()) {
        const m = /^source_([0-9a-f-]{36})$/.exec(k);
        if (m) sources[m[1]] = v === "smarttime" ? "smarttime" : "supplier";
      }
      await svc.confirmOrder(db, actor, id, ctx, sources);
    }
    else if (op === "cancel") await svc.cancelOrder(db, actor, id, reason, ctx);
    else if (op === "hold") await svc.holdOrder(db, actor, id, reason, ctx);
    else if (op === "resume") await svc.resumeOrder(db, actor, id, ctx);
    else throw new BusinessError("Unknown action.");
    sellerPaths(id);
    revalidatePath(`/admin/orders/${id}`);
    revalidatePath("/admin/warehouse", "layout");
    return { done: true, code: { confirm: "Approved. Stock is reserved and the parcel is in its packing queue.", cancel: "Order cancelled.", hold: "Order put on hold.", resume: "Order resumed." }[op] };
  });
}

export async function groupAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await currentActor();
    const id = String(fd.get("groupId") ?? "");
    await svc.advanceGroup(await getDb(), actor, id, String(fd.get("step") ?? "") as GroupAction, await requestCtx());
    revalidatePath("/supplier/orders", "layout");
    revalidatePath("/seller/orders", "layout");
    revalidatePath("/admin/orders", "layout");
    revalidatePath("/admin/warehouse", "layout");
    return { done: true, code: "saved" };
  });
}

export async function deliverySettingsAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await currentActor("settings.manage");
    const cost = parseLkr(String(fd.get("cost") ?? ""));
    const charge = parseLkr(String(fd.get("charge") ?? ""));
    if (cost === null) throw new BusinessError("Enter the courier cost in rupees, e.g. 350.", "invalid", "cost");
    if (charge === null) throw new BusinessError("Enter the delivery charge in rupees, or 0.", "invalid", "charge");
    await svc.setDeliverySettings(await getDb(), actor, { costCents: cost, chargeCents: charge }, await requestCtx());
    revalidatePath("/admin/couriers");
    return { done: true, code: "saved" };
  });
}
