"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "../db/client";
import { requestCtx } from "../auth/session";
import { attempt, currentActor } from "../auth/guard";
import type { FormState } from "../auth/actions";
import { BusinessError } from "../auth/actor";
import { DISTRICTS } from "../auth/validation";
import * as svc from "./service";

export async function saveWarehouseAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const name = String(fd.get("name") ?? "").trim();
    if (name.length < 2) throw new BusinessError("Enter a warehouse name.", "invalid", "name");
    const district = String(fd.get("district") ?? "");
    if (district && !(DISTRICTS as readonly string[]).includes(district)) throw new BusinessError("Choose a district.", "invalid", "district");
    await svc.saveWarehouse(await getDb(), await currentActor("supplier.inventory.manage"), String(fd.get("organizationId")), {
      id: String(fd.get("id") ?? "") || undefined, code: String(fd.get("code") ?? ""), name, district: district || null, address: String(fd.get("address") ?? ""),
    }, await requestCtx());
    revalidatePath("/supplier/inventory");
  });
}

const REASONS = ["receipt", "adjustment", "damage", "correction", "opening"] as const;

export async function adjustStockAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const reason = String(fd.get("reason")) as (typeof REASONS)[number];
    if (!REASONS.includes(reason)) throw new BusinessError("Choose a reason.", "invalid", "reason");
    const qty = Number(String(fd.get("quantity") ?? "").trim());
    if (!Number.isInteger(qty) || qty <= 0) throw new BusinessError("Enter a whole number above zero.", "invalid", "quantity");
    const direction = fd.get("direction") === "remove" ? -1 : 1;
    const onHand = await svc.adjustStock(await getDb(), await currentActor("supplier.inventory.manage"), {
      variantId: String(fd.get("variantId")), warehouseId: String(fd.get("warehouseId")), delta: qty * direction, reason, note: String(fd.get("note") ?? ""),
    }, await requestCtx());
    revalidatePath("/supplier/inventory");
    return { done: true, code: `On hand now: ${onHand}` };
  });
}
