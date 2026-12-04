/**
 * The order state machine. Pure functions only (no database), so every rule is easy to read and to test,
 * and client components can import the labels.
 *
 * Order (whole order):  pending_confirmation → stock_reserved → processing → packed → ready_for_dispatch → dispatched
 *   exceptions: out_of_stock (confirmation found too little stock; confirm again or cancel), on_hold (paused, resumes
 *   where it was), cancelled (only before anything is dispatched; reserved stock is released).
 * Fulfilment group (one supplier's parcel): pending → stock_reserved → processing → packed → ready_for_dispatch → dispatched,
 *   then it follows its courier shipment (Phase 5): in_transit → out_for_delivery → delivered, or delivery_failed
 *   (a failed attempt; the courier may try again) and returning (sent back to the supplier).
 * Once stock is reserved the order's status follows its groups: the least advanced group decides, except that a parcel
 * coming back (returning) or a failed delivery shows on the whole order. Returns and refunds arrive with Phase 7.
 */

export type OrderStatus =
  | "draft" | "pending_confirmation" | "confirmed" | "stock_reserved" | "processing" | "packed" | "ready_for_dispatch" | "dispatched"
  | "in_transit" | "out_for_delivery" | "delivered" | "completed"
  | "cancelled" | "on_hold" | "out_of_stock" | "delivery_failed" | "return_requested" | "returning" | "returned" | "refunded";
export type GroupStatus = "pending" | "stock_reserved" | "processing" | "packed" | "ready_for_dispatch" | "dispatched" | "cancelled"
  | "in_transit" | "out_for_delivery" | "delivered" | "delivery_failed" | "returning";
export type OrderAction = "confirm" | "cancel" | "hold" | "resume";
export type GroupAction = "start_picking" | "pack" | "ready" | "dispatch";

/** Statuses an order may be in when each order-level action is allowed. */
const ORDER_FROM: Record<OrderAction, readonly OrderStatus[]> = {
  confirm: ["pending_confirmation", "out_of_stock"],
  cancel: ["pending_confirmation", "out_of_stock", "stock_reserved", "processing", "packed", "ready_for_dispatch", "on_hold"],
  hold: ["pending_confirmation", "out_of_stock", "stock_reserved", "processing", "packed", "ready_for_dispatch"],
  resume: ["on_hold"],
};

export const canOrder = (action: OrderAction, status: OrderStatus) => ORDER_FROM[action].includes(status);

/** Group-level steps: from → to. Strictly one step at a time. */
export const GROUP_STEP: Record<GroupAction, { from: GroupStatus; to: GroupStatus }> = {
  start_picking: { from: "stock_reserved", to: "processing" },
  pack: { from: "processing", to: "packed" },
  ready: { from: "packed", to: "ready_for_dispatch" },
  dispatch: { from: "ready_for_dispatch", to: "dispatched" },
};

export const nextGroupAction = (status: GroupStatus): GroupAction | null =>
  (Object.keys(GROUP_STEP) as GroupAction[]).find((a) => GROUP_STEP[a].from === status) ?? null;

const RANK: Partial<Record<GroupStatus, number>> = {
  stock_reserved: 0, processing: 1, packed: 2, ready_for_dispatch: 3, dispatched: 4, in_transit: 5, out_for_delivery: 6, delivered: 7,
  delivery_failed: 4, returning: 4,
};
const BY_RANK = ["stock_reserved", "processing", "packed", "ready_for_dispatch", "dispatched", "in_transit", "out_for_delivery", "delivered"] as const;

/**
 * The order status that follows from its groups once stock is reserved. Cancelled groups are ignored; if any work
 * has started anywhere, a group that is still waiting counts as processing. A parcel coming back, or a failed
 * delivery, shows on the whole order.
 */
export function aggregate(groups: readonly GroupStatus[]): OrderStatus {
  const live = groups.filter((g) => g !== "cancelled");
  if (!live.length) return "cancelled";
  if (live.some((g) => RANK[g] === undefined)) return "pending_confirmation";
  if (live.includes("returning")) return "returning";
  if (live.includes("delivery_failed")) return "delivery_failed";
  const ranks = live.map((g) => RANK[g]!);
  const min = Math.min(...ranks), max = Math.max(...ranks);
  if (min === 0) return max > 0 ? "processing" : "stock_reserved";
  return BY_RANK[min];
}

/** Nothing can be cancelled once a parcel has left. */
export const anyDispatched = (groups: readonly GroupStatus[]) => groups.some((g) => (RANK[g] ?? -1) >= 4);

export const ORDER_LABEL: Record<OrderStatus, string> = {
  draft: "Draft", pending_confirmation: "Needs confirmation", confirmed: "Confirmed", stock_reserved: "Confirmed, stock reserved",
  processing: "Being picked", packed: "Packed", ready_for_dispatch: "Ready for dispatch", dispatched: "Dispatched",
  in_transit: "In transit", out_for_delivery: "Out for delivery", delivered: "Delivered", completed: "Completed",
  cancelled: "Cancelled", on_hold: "On hold", out_of_stock: "Out of stock", delivery_failed: "Delivery failed",
  return_requested: "Return requested", returning: "Returning", returned: "Returned", refunded: "Refunded",
};

export const GROUP_LABEL: Record<GroupStatus, string> = {
  pending: "Waiting for confirmation", stock_reserved: "To pick", processing: "Picking", packed: "Packed",
  ready_for_dispatch: "Ready for dispatch", dispatched: "Dispatched", cancelled: "Cancelled",
  in_transit: "In transit", out_for_delivery: "Out for delivery", delivered: "Delivered", delivery_failed: "Delivery failed", returning: "Coming back",
};

export const GROUP_ACTION_LABEL: Record<GroupAction, string> = {
  start_picking: "Start picking", pack: "Mark packed", ready: "Ready for dispatch", dispatch: "Handed to the courier",
};

export type PaymentStatus =
  | "pending_payment" | "authorized" | "paid" | "failed" | "refunded" | "partially_refunded"
  | "cod_awaiting_collection" | "cod_collected" | "cod_reconciled";
export const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  pending_payment: "Not yet due", authorized: "Authorised", paid: "Paid", failed: "Failed", refunded: "Refunded", partially_refunded: "Partly refunded",
  cod_awaiting_collection: "Cash on delivery: to collect", cod_collected: "Cash collected", cod_reconciled: "Cash reconciled",
};

export type Channel = "marketplace" | "shop" | "facebook" | "whatsapp" | "instagram" | "tiktok" | "phone" | "offline";
export const CHANNEL_LABEL: Record<Channel, string> = {
  marketplace: "Smarttime catalogue", shop: "Online shop", facebook: "Facebook", whatsapp: "WhatsApp", instagram: "Instagram",
  tiktok: "TikTok", phone: "Telephone", offline: "Offline sale",
};
/** Channels a seller can pick for a manual order. */
export const MANUAL_CHANNELS: readonly Channel[] = ["facebook", "whatsapp", "instagram", "tiktok", "phone", "offline"];

/** Steps a customer sees on their order page. */
export function customerStep(status: OrderStatus): 0 | 1 | 2 | 3 {
  if (["pending_confirmation", "out_of_stock", "on_hold", "draft"].includes(status)) return 0; // received
  if (["confirmed", "stock_reserved", "processing", "packed", "ready_for_dispatch"].includes(status)) return 1; // being prepared
  if (["dispatched", "in_transit", "out_for_delivery", "delivery_failed"].includes(status)) return 2; // on the way
  return 3; // delivered or closed
}
