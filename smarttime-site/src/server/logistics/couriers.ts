/**
 * Courier adapters. Every courier is reached through this interface, so a courier with an official, documented API can
 * be added later as another adapter without touching orders or the pages.
 *
 * Today there are two kinds, and neither talks to any courier's systems:
 * - manual: Smarttime or the supplier books the parcel with the courier themselves (phone, the courier's own portal or
 *   pickup) and types the courier's waybill number here, or uses Smarttime's own number for its own riders.
 *   Tracking updates are typed in or imported from the courier's CSV report.
 * - sandbox: development only. Makes up a waybill number and can simulate tracking updates. Clearly labelled; refused in
 *   production (see sandboxCourierEnabled).
 * No courier API endpoints are invented here: an API adapter is added only from the courier's official documentation and
 * real credentials, with the owner's approval.
 */
import { randomInt } from "node:crypto";
import { normalizeTracking, validTracking, type TrackingStatus } from "./shipping";

export type CourierKind = "manual" | "sandbox";
export type BookingInput = { reference: string; parcel: number; codCents: number; district: string; trackingNumber?: string | null };
export type Booking = { trackingNumber: string };

export interface CourierAdapter {
  kind: CourierKind;
  /** Books a parcel and returns its waybill / tracking number. Throws a message for the person on bad input. */
  book(input: BookingInput): Booking;
  /** What the next simulated update would be (sandbox only). */
  simulateNext?(current: string): TrackingStatus | null;
}

export class BookingError extends Error {}

const manual: CourierAdapter = {
  kind: "manual",
  book({ reference, parcel, trackingNumber }) {
    // Without a courier number, the parcel goes out under Smarttime's own: the order reference and parcel number.
    const n = trackingNumber?.trim() ? normalizeTracking(trackingNumber) : `${reference}-${parcel}`;
    if (!validTracking(n)) throw new BookingError("Waybill numbers have 4 to 40 letters, digits or dashes.");
    return { trackingNumber: n };
  },
};

const SANDBOX_STEPS: Record<string, TrackingStatus | null> = { dispatched: "in_transit", in_transit: "out_for_delivery", out_for_delivery: "delivered", failed_attempt: "out_for_delivery" };

const sandbox: CourierAdapter = {
  kind: "sandbox",
  book() {
    return { trackingNumber: "SBX" + Array.from({ length: 10 }, () => randomInt(10)).join("") };
  },
  simulateNext: (current) => SANDBOX_STEPS[current] ?? null,
};

export const ADAPTERS: Record<CourierKind, CourierAdapter> = { manual, sandbox };
export const adapterFor = (kind: CourierKind) => ADAPTERS[kind];
