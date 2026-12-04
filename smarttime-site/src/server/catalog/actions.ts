"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "../db/client";
import { requestCtx } from "../auth/session";
import { attempt, currentActor } from "../auth/guard";
import { fieldErrors } from "../auth/validation";
import type { FormState } from "../auth/actions";
import { BusinessError } from "../auth/actor";
import { parseLkr } from "../lib/money";
import { newKey, processProductImage, storage, UploadError } from "../lib/files";
import * as svc from "./service";
import { importProductsCsv, MAX_IMPORT_BYTES } from "./import";

const variantSchema = z.object({
  id: z.string().uuid().optional(),
  sku: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/, "SKUs use letters, numbers, dot, dash or underscore."),
  optionLabel: z.string().trim().max(80).default(""),
  cost: z.string(),
  weightGrams: z.string().trim().optional().default(""),
  recommended: z.string().trim().optional().default(""),
  minPrice: z.string().trim().optional().default(""),
  active: z.boolean().optional().default(true),
});
const productSchema = z.object({
  name: z.string().trim().min(3, "Name needs at least 3 characters.").max(160),
  description: z.string().trim().max(5000),
  brand: z.string().trim().max(80).optional().default(""),
  categoryId: z.string().uuid("Choose a category.").or(z.literal("")),
  origin: z.enum(["imported", "local", "branded"]).or(z.literal("")),
  warranty: z.string().trim().max(200),
  returnPolicy: z.string().trim().max(1000),
  dispatchDays: z.string().trim().regex(/^(|[0-9]|[1-5][0-9]|60)$/, "Dispatch time is 0 to 60 working days."),
  variants: z.array(variantSchema).min(1, "Add at least one variant.").max(100),
});

/** Optional rupee amount: empty = not set. */
function optionalLkr(raw: string, label: string, i: number) {
  if (!raw) return null;
  const c = parseLkr(raw);
  if (!c) throw new BusinessError(`Variant ${i + 1}: ${label} must be an amount above zero, or left empty.`, "invalid", "variants");
  return c;
}

function parseProduct(fd: FormData): svc.ProductInput {
  let variants: unknown;
  try { variants = JSON.parse(String(fd.get("variants") ?? "[]")); } catch { variants = []; }
  const s = (k: string) => String(fd.get(k) ?? "");
  const p = productSchema.safeParse({
    name: fd.get("name"), description: s("description"), brand: s("brand"), categoryId: s("categoryId"),
    origin: s("origin"), warranty: s("warranty"), returnPolicy: s("returnPolicy"), dispatchDays: s("dispatchDays"), variants,
  });
  if (!p.success) {
    const f = fieldErrors(p.error);
    const first = Object.entries(f)[0];
    throw new BusinessError(first[1], "invalid", first[0]);
  }
  return {
    name: p.data.name, description: p.data.description, brand: p.data.brand, categoryId: p.data.categoryId || null,
    origin: p.data.origin || null, warranty: p.data.warranty || null, returnPolicy: p.data.returnPolicy || null,
    dispatchDays: p.data.dispatchDays === "" ? null : Number(p.data.dispatchDays),
    variants: p.data.variants.map((v, i) => {
      const cost = parseLkr(v.cost);
      if (!cost) throw new BusinessError(`Variant ${i + 1}: enter a price above zero, e.g. 1250 or 1250.50.`, "invalid", "variants");
      const w = v.weightGrams ? Number(v.weightGrams) : null;
      if (w !== null && (!Number.isInteger(w) || w <= 0)) throw new BusinessError(`Variant ${i + 1}: weight is a whole number of grams.`, "invalid", "variants");
      return {
        id: v.id, sku: v.sku, optionLabel: v.optionLabel, costCents: cost, weightGrams: w, active: v.active,
        recommendedCents: optionalLkr(v.recommended, "suggested retail price", i), minPriceCents: optionalLkr(v.minPrice, "lowest allowed price", i),
      };
    }),
  };
}

export async function createProductAction(_: FormState, fd: FormData): Promise<FormState> {
  let id: string | undefined;
  const r = await attempt(async () => {
    const actor = await currentActor("supplier.products.manage");
    id = await svc.createProduct(await getDb(), actor, String(fd.get("organizationId")), parseProduct(fd), await requestCtx());
  });
  if (r.error || !id) return r;
  redirect(`/supplier/products/${id}?created=1`);
}

export async function updateProductAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await currentActor("supplier.products.manage");
    const id = String(fd.get("productId"));
    const res = await svc.updateProduct(await getDb(), actor, id, parseProduct(fd), await requestCtx());
    revalidatePath(`/supplier/products/${id}`);
    return { done: true, error: undefined, code: res?.reReview ? "re_review" : "saved" };
  });
}

export async function uploadProductImagesAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await currentActor("supplier.products.manage");
    const id = String(fd.get("productId"));
    const files = fd.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
    if (!files.length) throw new BusinessError("Choose one or more photos.");
    const db = await getDb(), ctx = await requestCtx();
    const problems: string[] = [];
    for (const f of files.slice(0, svc.MAX_IMAGES)) {
      try {
        const img = await processProductImage(Buffer.from(await f.arrayBuffer()));
        const key = newKey("products", "webp");
        await storage.put(key, img.data);
        try { await svc.addProductImage(db, actor, id, { storageKey: key, contentType: img.contentType, width: img.width, height: img.height, bytes: img.data.length, tint: img.tint }, ctx); }
        catch (e) { await storage.remove(key); throw e; }
      } catch (e) {
        if (e instanceof UploadError || e instanceof BusinessError) problems.push(`${f.name}: ${e.message}`);
        else throw e;
      }
    }
    revalidatePath(`/supplier/products/${id}`);
    return problems.length ? { error: problems.join(" ") } : { done: true };
  });
}

export async function removeProductImageAction(fd: FormData) {
  let productId = "";
  await attempt(async () => {
    const img = await svc.removeProductImage(await getDb(), await currentActor("supplier.products.manage"), String(fd.get("imageId")), await requestCtx());
    productId = img.productId;
    await storage.remove(img.storageKey);
  });
  if (productId) revalidatePath(`/supplier/products/${productId}`);
}

export async function setCoverAction(fd: FormData) {
  await attempt(async () => svc.makeCover(await getDb(), await currentActor("supplier.products.manage"), String(fd.get("imageId"))));
  revalidatePath(`/supplier/products/${String(fd.get("productId"))}`);
}

export async function submitProductAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const id = String(fd.get("productId"));
    await svc.submitProduct(await getDb(), await currentActor("supplier.products.manage"), id, await requestCtx());
    revalidatePath(`/supplier/products/${id}`);
  });
}

export async function archiveProductAction(fd: FormData) {
  const r = await attempt(async () => svc.archiveProduct(await getDb(), await currentActor("supplier.products.manage"), String(fd.get("productId")), await requestCtx()));
  if (!r.error) redirect("/supplier/products?archived=1");
}

/** Prices typed per variant on the admin review page: smart_<variantId> (required), retail_<variantId> and original_<variantId> (optional). */
function pricesFrom(fd: FormData): svc.VariantPriceInput[] {
  const out: svc.VariantPriceInput[] = [];
  for (const [k, raw] of fd.entries()) {
    const m = /^smart_([0-9a-f-]{36})$/.exec(k);
    if (!m) continue;
    const smart = String(raw).trim();
    const retail = String(fd.get(`retail_${m[1]}`) ?? "").trim();
    const smartCents = parseLkr(smart);
    if (smart && smartCents === null) throw new BusinessError("Enter prices in rupees, e.g. 4,300.", "invalid", "prices");
    const retailCents = retail ? parseLkr(retail) : null;
    if (retail && retailCents === null) throw new BusinessError("Enter prices in rupees, e.g. 5,450.", "invalid", "prices");
    const original = String(fd.get(`original_${m[1]}`) ?? "").trim();
    const originalCents = original ? parseLkr(original) : null;
    if (original && originalCents === null) throw new BusinessError("Enter prices in rupees, e.g. 6,500.", "invalid", "prices");
    out.push({ variantId: m[1], smartCents, retailCents, originalCents });
  }
  return out;
}

export async function reviewProductAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const id = String(fd.get("productId"));
    const approve = fd.get("decision") === "approve";
    await svc.reviewProduct(await getDb(), await currentActor("products.review"), id, approve ? "approve" : "reject", String(fd.get("note") ?? ""), await requestCtx(), approve ? pricesFrom(fd) : []);
    revalidatePath(`/admin/products/${id}`);
    revalidatePath("/admin/products");
    revalidatePath("/shop");
  });
}

export async function setProductPricesAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const id = String(fd.get("productId"));
    await svc.setProductPrices(await getDb(), await currentActor("products.review"), id, pricesFrom(fd), await requestCtx());
    revalidatePath(`/admin/products/${id}`);
    revalidatePath("/shop");
  });
}

export async function importCsvAction(_: FormState, fd: FormData): Promise<FormState & { importErrors?: { row: number; message: string }[]; summary?: string }> {
  let result: Awaited<ReturnType<typeof importProductsCsv>> | undefined;
  const r = await attempt(async () => {
    const actor = await currentActor("supplier.products.manage");
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) throw new BusinessError("Choose a CSV file.", "invalid", "file");
    if (file.size > MAX_IMPORT_BYTES) throw new BusinessError("The file is larger than 2 MB.", "invalid", "file");
    const text = new TextDecoder("utf-8", { fatal: false }).decode(await file.arrayBuffer());
    result = await importProductsCsv(await getDb(), actor, String(fd.get("organizationId")), text, await requestCtx());
  });
  if (r.error || !result) return r;
  if (!result.ok) return { error: `Nothing was imported. Fix the ${result.errors.length === 1 ? "problem" : "problems"} below and upload the file again.`, importErrors: result.errors };
  revalidatePath("/supplier/products");
  return { done: true, summary: `Imported ${result.products} product${result.products === 1 ? "" : "s"} with ${result.variants} variant${result.variants === 1 ? "" : "s"} as drafts${result.stockRows ? `, and opening stock for ${result.stockRows}` : ""}. Add photos, then submit each product for review.` };
}

export async function saveCategoryAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const slug = String(fd.get("slug") ?? "").trim().toLowerCase();
    const name = String(fd.get("name") ?? "").trim();
    if (name.length < 2) throw new BusinessError("Enter a name.", "invalid", "name");
    if (!/^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$/.test(slug)) throw new BusinessError("Use lower-case letters, numbers and hyphens.", "invalid", "slug");
    await svc.saveCategory(await getDb(), await currentActor("categories.manage"), {
      id: String(fd.get("id") ?? "") || undefined, name, slug, parentId: String(fd.get("parentId") ?? "") || null,
      active: fd.get("active") !== "off", sortOrder: Number(fd.get("sortOrder") ?? 0) || 0,
    }, await requestCtx());
    revalidatePath("/admin/categories");
  });
}
