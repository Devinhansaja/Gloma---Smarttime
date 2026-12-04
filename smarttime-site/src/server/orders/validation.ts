/** Input rules for orders, shared by checkout and manual orders. Checked on the server; the browser copy is a convenience. */
import { z } from "zod";
import { DISTRICTS } from "@/store/districts";
import { MANUAL_CHANNELS, type Channel } from "./machine";

const digits = (v: string) => v.replace(/[\s()-]/g, "");
/** "+94 77 123 4567", "94771234567" and "0771234567" all become "0771234567". */
export const normalizePhone = (v: string) => digits(v).replace(/^\+?94(?=\d{9}$)/, "0");

const text = (min: number, max: number, msg: string) => z.string().trim().min(min, msg).max(max, `Keep it under ${max} characters.`);
const optional = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters.`).optional().transform((v) => v || null);

export const customerSchema = z.object({
  customerName: text(2, 80, "Enter the name for delivery."),
  customerPhone: z.string().transform(normalizePhone).refine((v) => /^07\d{8}$/.test(v), "Enter a Sri Lankan mobile number, e.g. 077 123 4567."),
  customerPhone2: z.string().optional().transform((v) => (v?.trim() ? normalizePhone(v) : null))
    .refine((v) => v === null || /^0\d{9}$/.test(v), "Enter a Sri Lankan phone number, or leave it empty."),
  address: text(6, 200, "Enter the house number and street."),
  city: text(2, 60, "Enter the town or city."),
  district: z.string().refine((v) => (DISTRICTS as readonly string[]).includes(v), "Choose a district."),
  postalCode: z.string().trim().optional().transform((v) => v || null).refine((v) => v === null || /^\d{5}$/.test(v), "Postal codes have 5 digits."),
  deliveryInstructions: optional(300),
});
export type CustomerInput = z.output<typeof customerSchema>;

export const idempotencyKey = z.string().regex(/^[A-Za-z0-9_-]{16,64}$/, "Refresh the page and try again.");

export const manualSchema = customerSchema.extend({
  channel: z.string().refine((v): v is Channel => (MANUAL_CHANNELS as readonly string[]).includes(v), "Choose where the order came from."),
  sellerNote: optional(500),
  idempotencyKey,
});
