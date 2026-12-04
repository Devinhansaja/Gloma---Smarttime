"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "../db/client";
import { orders } from "../db/schema";
import { requestCtx } from "../auth/session";
import { attempt, currentActor } from "../auth/guard";
import type { FormState } from "../auth/actions";
import { BusinessError } from "../auth/actor";
import { rateLimit } from "../auth/service";
import { encryptionKey } from "../env";
import { orderAccessKey } from "../orders/service";
import { normalizePhone } from "../orders/validation";
import * as svc from "./service";
import { parseEventTime, TRACKING_STATUSES, type TrackingStatus } from "./shipping";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "");

function refresh() {
  revalidatePath("/supplier/orders", "layout");
  revalidatePath("/seller/orders", "layout");
  revalidatePath("/admin/orders", "layout");
  revalidatePath("/admin/shipments", "layout");
}

/** Supplier (or staff): book a packed parcel with a courier. */
export async function bookShipmentAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await currentActor();
    await svc.bookShipment(await getDb(), actor, str(fd, "groupId"), { providerId: str(fd, "providerId"), trackingNumber: str(fd, "trackingNumber") || null }, await requestCtx());
    refresh();
    return { done: true, code: "Booked. Print the waybill, stick it on the parcel, then hand it over." };
  });
}

export async function cancelBookingAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await currentActor();
    await svc.cancelBooking(await getDb(), actor, str(fd, "shipmentId"), str(fd, "reason"), await requestCtx());
    refresh();
    return { done: true, code: "Booking cancelled. You can book the parcel again." };
  });
}

/** A tracking update typed in. The time comes from a datetime-local field and is Sri Lankan time. */
export async function trackingAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await currentActor();
    const status = str(fd, "status") as TrackingStatus;
    if (!TRACKING_STATUSES.includes(status)) throw new BusinessError("Choose what happened.", "invalid", "status");
    const at = parseEventTime(str(fd, "occurredAt"));
    if (!at) throw new BusinessError("Enter when it happened.", "invalid", "occurredAt");
    await svc.recordTracking(await getDb(), actor, str(fd, "shipmentId"), {
      status, occurredAt: at, location: str(fd, "location") || null, note: str(fd, "note") || null, receivedBy: str(fd, "receivedBy") || null,
    }, await requestCtx());
    refresh();
    return { done: true, code: "Update saved." };
  });
}

/** Development only: the test courier's next simulated update. */
export async function sandboxAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await currentActor("orders.support");
    const step = await svc.sandboxAdvance(await getDb(), actor, str(fd, "shipmentId"), await requestCtx());
    refresh();
    return { done: true, code: `Test courier: ${step.replace(/_/g, " ")}.` };
  });
}

export type ImportState = FormState & { importErrors?: { row: number; message: string }[]; summary?: string };

/** Staff: a courier's tracking report as CSV. Nothing is imported when any row is wrong. */
export async function importTrackingAction(_: ImportState, fd: FormData): Promise<ImportState> {
  let out: ImportState = {};
  const r = await attempt(async (): Promise<FormState> => {
    const actor = await currentActor("orders.support");
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) throw new BusinessError("Choose the courier's CSV file.", "invalid", "file");
    if (file.size > 1_000_000) throw new BusinessError("The file is over 1 MB. Split it into smaller files.", "invalid", "file");
    const rep = await svc.importTrackingCsv(await getDb(), actor, str(fd, "providerId"), await file.text(), await requestCtx());
    if (rep.errors.length) {
      out = { importErrors: rep.errors };
      return { error: `Nothing was imported: ${rep.errors.length} row${rep.errors.length === 1 ? " needs" : "s need"} fixing.` };
    }
    refresh();
    const skipped = [rep.duplicate && `${rep.duplicate} already recorded`, rep.late && `${rep.late} older than the latest update (kept in the history)`, rep.refused && `${rep.refused} that didn't fit the parcel's state (kept in the history)`].filter(Boolean);
    out = { summary: `${rep.rows} row${rep.rows === 1 ? "" : "s"} read: ${rep.applied} applied${rep.same ? `, ${rep.same} repeat scans` : ""}${skipped.length ? `; ${skipped.join("; ")}` : ""}.` };
    return { done: true };
  });
  return { ...r, ...out };
}

export async function createCourierAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await currentActor("couriers.manage");
    await svc.createProvider(await getDb(), actor, { name: str(fd, "name"), code: str(fd, "code"), trackingUrl: str(fd, "trackingUrl") || null, phone: str(fd, "phone") || null, note: str(fd, "note") || null }, await requestCtx());
    revalidatePath("/admin/couriers");
    return { done: true, code: "Courier added." };
  });
}

export async function courierActiveAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await currentActor("couriers.manage");
    await svc.setProviderActive(await getDb(), actor, str(fd, "id"), str(fd, "active") === "true", await requestCtx());
    revalidatePath("/admin/couriers");
    return { done: true };
  });
}

/**
 * Public order tracking (/track): the order number and the phone number it was placed with. On a match the customer is
 * sent to their order page; otherwise one message for every failure, so the form can't be used to find orders.
 */
export async function trackLookupAction(_: FormState, fd: FormData): Promise<FormState> {
  const r = await attempt(async (): Promise<FormState> => {
    const db = await getDb();
    const ctx = await requestCtx();
    const ref = str(fd, "reference").trim().toUpperCase().replace(/\s+/g, "");
    const phone = normalizePhone(str(fd, "phone"));
    const values = { reference: str(fd, "reference").slice(0, 20), phone: str(fd, "phone").slice(0, 20) };
    if (!(await rateLimit(db, `track:ip:${ctx.ip ?? "?"}`, 20, 3600_000))) return { error: "Too many tries from this network. Please wait an hour and try again.", values };
    if (!/^ST-[0-9A-Z]{8}$/.test(ref)) return { error: "Order numbers look like ST-7KQ2M9XA. It's on your order message.", fields: { reference: "Check the order number." }, values };
    if (!/^0\d{9}$/.test(phone)) return { error: "Enter the phone number you gave when ordering.", fields: { phone: "Check the phone number." }, values };
    if (!(await rateLimit(db, `track:ref:${ref}`, 5, 3600_000))) return { error: "Too many tries for this order. Please wait an hour and try again.", values };
    const [o] = await db.select({ key: orders.idempotencyKey, p1: orders.customerPhone, p2: orders.customerPhone2 }).from(orders).where(eq(orders.reference, ref));
    if (!o || (o.p1 !== phone && o.p2 !== phone)) return { error: "We couldn't find an order with that number and phone. Check both, or contact the shop you ordered from.", values };
    redirect(`/orders/${orderAccessKey(encryptionKey(), o.key)}`);
  });
  return r;
}
