"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "../db/client";
import { requestCtx } from "../auth/session";
import { attempt, currentActor } from "../auth/guard";
import type { FormState } from "../auth/actions";
import * as svc from "./service";
import { markAlertsRead } from "./alerts";
import { adjustSmarttimeStock } from "../warehouse/service";
import { createAccount, issueTemporaryPassword } from "./accounts";

export async function userStatusAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const status = String(fd.get("status"));
    if (!["active", "suspended", "disabled"].includes(status)) return { error: "Unknown status." };
    await svc.changeUserStatus(await getDb(), await currentActor("users.manage"), String(fd.get("userId")), status as "active", String(fd.get("reason") ?? ""), await requestCtx());
    revalidatePath("/admin/users");
  });
}

export async function resetMfaAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    await svc.resetUserMfa(await getDb(), await currentActor("users.manage"), String(fd.get("userId")), await requestCtx());
    revalidatePath("/admin/users");
  });
}

export async function reviewShopAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const decision = String(fd.get("decision"));
    if (!["approve", "suspend", "reinstate"].includes(decision)) return { error: "Unknown decision." };
    await svc.reviewShop(await getDb(), await currentActor("sellers.review"), String(fd.get("shopId")), decision as "approve", String(fd.get("reason") ?? ""), await requestCtx());
    revalidatePath("/admin/sellers");
  });
}

export async function markAlertsReadAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const id = String(fd.get("alertId") ?? "");
    await markAlertsRead(await getDb(), await currentActor("orders.read_all"), /^[0-9a-f-]{36}$/.test(id) ? id : undefined);
    revalidatePath("/admin", "layout");
  });
}

export async function smarttimeStockAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const qty = Number(String(fd.get("qty") ?? "").trim());
    const dir = fd.get("dir") === "out" ? -1 : 1;
    if (!Number.isInteger(qty) || qty < 1) return { fields: { qty: "Enter how many, e.g. 10." } };
    await adjustSmarttimeStock(await getDb(), await currentActor("orders.support"), { variantId: String(fd.get("variantId") ?? ""), delta: dir * qty, note: String(fd.get("note") ?? "") }, await requestCtx());
    revalidatePath("/admin/catalogue");
    revalidatePath("/admin/orders", "layout");
    return { done: true, code: dir > 0 ? `Added ${qty} to the Smarttime warehouse.` : `Took ${qty} off the Smarttime warehouse.` };
  });
}

export async function createAccountAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const g = (k: string) => String(fd.get(k) ?? "").trim();
    const kind = g("kind") === "supplier" ? "supplier" : "reseller";
    const base = { fullName: g("fullName"), email: g("email"), phone: g("phone"), district: g("district") || null };
    const r = await createAccount(await getDb(), await currentActor("users.manage"),
      kind === "reseller" ? { kind, ...base, shopName: g("shopName"), handle: g("handle") } : { kind, ...base, businessName: g("businessName"), address: g("address") || null },
      await requestCtx());
    revalidatePath("/admin/users");
    revalidatePath(kind === "reseller" ? "/admin/sellers" : "/admin/suppliers");
    return { done: true, code: "saved", values: { email: r.email, password: r.password } };
  });
}

export async function temporaryPasswordAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const r = await issueTemporaryPassword(await getDb(), await currentActor("users.manage"), String(fd.get("userId") ?? ""), await requestCtx());
    revalidatePath("/admin/users");
    return { done: true, code: "saved", values: { email: r.email, password: r.password } };
  });
}
