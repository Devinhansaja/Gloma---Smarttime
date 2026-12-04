/** Status pills for orders and parcels, shared by the seller hub, supplier portal and admin (server-safe). */
import { GROUP_LABEL, ORDER_LABEL, PAYMENT_LABEL, type GroupStatus, type OrderStatus, type PaymentStatus } from "@/server/orders/machine";

const ORDER_TONE: Partial<Record<OrderStatus, "ok" | "warn" | "bad" | "muted" | "info">> = {
  pending_confirmation: "warn", out_of_stock: "bad", on_hold: "warn", cancelled: "muted",
  stock_reserved: "info", processing: "info", packed: "info", ready_for_dispatch: "info",
  dispatched: "ok", in_transit: "ok", out_for_delivery: "ok", delivered: "ok", completed: "ok",
  delivery_failed: "bad", returning: "warn",
};
const GROUP_TONE: Partial<Record<GroupStatus, "ok" | "warn" | "info" | "muted">> = {
  pending: "muted", stock_reserved: "warn", processing: "info", packed: "info", ready_for_dispatch: "info", dispatched: "ok", cancelled: "muted",
  in_transit: "ok", out_for_delivery: "ok", delivered: "ok", delivery_failed: "warn", returning: "warn",
};

export const OrderPill = ({ status }: { status: string }) => (
  <span className={`p-pill p-pill--${ORDER_TONE[status as OrderStatus] ?? "muted"}`} style={{ textTransform: "none" }}>{ORDER_LABEL[status as OrderStatus] ?? status}</span>
);
export const GroupPill = ({ status }: { status: string }) => (
  <span className={`p-pill p-pill--${GROUP_TONE[status as GroupStatus] ?? "muted"}`} style={{ textTransform: "none" }}>{GROUP_LABEL[status as GroupStatus] ?? status}</span>
);
export const paymentLabel = (s: string) => PAYMENT_LABEL[s as PaymentStatus] ?? s;
