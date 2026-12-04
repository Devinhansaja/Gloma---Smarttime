"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb } from "../db/client";
import { appUrl } from "../env";
import { requestCtx } from "../auth/session";
import { attempt, currentActor } from "../auth/guard";
import { fieldErrors, supplierSignupSchema } from "../auth/validation";
import type { FormState } from "../auth/actions";
import { BusinessError } from "../auth/actor";
import { newKey, safeFileName, sniffDocument, storage } from "../lib/files";
import * as svc from "./service";

export async function registerSupplierAction(_: FormState, fd: FormData): Promise<FormState> {
  const keys = ["fullName", "email", "phone", "businessName", "legalName", "registrationNo", "district", "address"];
  const raw = Object.fromEntries(keys.map((k) => [k, String(fd.get(k) ?? "")]));
  const parsed = supplierSignupSchema.safeParse({ ...raw, password: fd.get("password"), acceptTerms: fd.get("acceptTerms") === "on" });
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values: raw };
  const r = await attempt(async () => { await svc.registerSupplier(await getDb(), parsed.data, await requestCtx(), { appUrl: appUrl() }); });
  if (r.error) return { ...r, values: raw };
  redirect(`/verify-email?sent=1&email=${encodeURIComponent(parsed.data.email)}`);
}

const KINDS = ["business_registration", "owner_nic", "bank_proof", "other"] as const;

export async function uploadDocumentAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await currentActor("supplier.profile.manage");
    const orgId = String(fd.get("organizationId") ?? "");
    const kind = String(fd.get("kind") ?? "") as (typeof KINDS)[number];
    if (!KINDS.includes(kind)) throw new BusinessError("Choose the document type.", "invalid", "kind");
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) throw new BusinessError("Choose a file to upload.", "invalid", "file");
    const data = Buffer.from(await file.arrayBuffer());
    const { type, ext } = sniffDocument(data);
    const key = newKey("documents", ext);
    await storage.put(key, data);
    try {
      await svc.addDocument(await getDb(), actor, orgId, { kind, storageKey: key, fileName: safeFileName(file.name), contentType: type, bytes: data.length }, await requestCtx());
    } catch (e) { await storage.remove(key); throw e; }
    revalidatePath("/supplier/verification");
    return { done: true };
  });
}

export async function removeDocumentAction(fd: FormData) {
  await attempt(async () => {
    const actor = await currentActor("supplier.profile.manage");
    const doc = await svc.removeDocument(await getDb(), actor, String(fd.get("documentId")), await requestCtx());
    await storage.remove(doc.storageKey);
  });
  revalidatePath("/supplier/verification");
}

export async function submitApplicationAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await currentActor("supplier.profile.manage");
    await svc.submitForReview(await getDb(), actor, String(fd.get("organizationId")), await requestCtx());
    revalidatePath("/supplier", "layout");
  });
}

export async function reviewSupplierAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await currentActor("suppliers.review");
    const id = String(fd.get("organizationId"));
    await svc.reviewSupplier(await getDb(), actor, id, String(fd.get("decision")) as svc.SupplierDecision, String(fd.get("reason") ?? ""), await requestCtx());
    revalidatePath(`/admin/suppliers/${id}`);
    revalidatePath("/admin/suppliers");
  });
}
