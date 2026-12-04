/**
 * Approve, hold, resume and cancel buttons for one order (seller hub and admin). Only the steps the order allows are shown.
 * Only Smarttime staff approve orders: pass `approval` (one entry per parcel) on admin pages. For each parcel staff
 * choose who ships it: the supplier, or Smarttime from its own warehouse when it holds enough stock.
 */
export type ParcelChoice = { id: string; number: number; supplier: string; items: string; warehouseOk: boolean; warehouseNote: string };
import { ActionForm, FieldError } from "@/components/admin/ActionForm";
import { orderAction } from "@/server/orders/actions";
import { anyDispatched, canOrder, type GroupStatus, type OrderStatus } from "@/server/orders/machine";

export default function OrderActions({ orderId, status, groups, btn = "s-btn s-btn--sm", approval }: { orderId: string; status: OrderStatus; groups: GroupStatus[]; btn?: string; approval?: ParcelChoice[] }) {
  const id = <input type="hidden" name="orderId" value={orderId} />;
  const canCancel = canOrder("cancel", status) && !anyDispatched(groups);
  if (!canOrder("confirm", status) && !canOrder("hold", status) && status !== "on_hold" && !canCancel) return null;
  return (
    <div className="o-acts">
      {canOrder("confirm", status) && !approval && (
        <p className="o-sub" style={{ margin: 0 }}>{status === "out_of_stock" ? "Smarttime is waiting for stock before approving this order." : "Waiting for Smarttime to approve this order. You'll see it move on here."}</p>
      )}
      {canOrder("confirm", status) && approval && (
        <ActionForm action={orderAction} className="" success="Approved.">
          {id}<input type="hidden" name="op" value="confirm" />
          {approval.map((p) => (
            <fieldset key={p.id} className="o-src">
              <legend>Parcel {p.number}: {p.supplier}<span className="o-sub">{p.items}</span></legend>
              <label><input type="radio" name={`source_${p.id}`} value="smarttime" defaultChecked={p.warehouseOk} disabled={!p.warehouseOk} /> From Smarttime warehouse, to the courier<span className="o-sub">{p.warehouseNote}</span></label>
              <label><input type="radio" name={`source_${p.id}`} value="supplier" defaultChecked={!p.warehouseOk} /> Supplier sends it (through Smarttime)</label>
            </fieldset>
          ))}
          <button className={`${btn} s-btn--ink`} type="submit">{status === "out_of_stock" ? "Try approving again" : "Approve order"}</button>
        </ActionForm>
      )}
      {status === "on_hold" && (
        <ActionForm action={orderAction} className="">
          {id}<input type="hidden" name="op" value="resume" />
          <button className={`${btn} s-btn--ink`} type="submit">Resume order</button>
        </ActionForm>
      )}
      {canOrder("hold", status) && (
        <details>
          <summary>Put on hold</summary>
          <ActionForm action={orderAction} className="">
            {id}<input type="hidden" name="op" value="hold" />
            <label className="sr-only" htmlFor={`hold-${orderId}`}>Reason</label>
            <input id={`hold-${orderId}`} type="text" name="reason" maxLength={300} placeholder="Why, e.g. customer asked to wait until Friday" />
            <FieldError name="reason" />
            <button className={`${btn} s-btn--line`} type="submit">Put on hold</button>
          </ActionForm>
        </details>
      )}
      {canCancel && (
        <details>
          <summary>Cancel order</summary>
          <ActionForm action={orderAction} className="" confirmText="Cancel this order? Reserved stock goes back to the supplier.">
            {id}<input type="hidden" name="op" value="cancel" />
            <label className="sr-only" htmlFor={`cancel-${orderId}`}>Reason</label>
            <input id={`cancel-${orderId}`} type="text" name="reason" maxLength={300} placeholder="Why, e.g. customer changed their mind" />
            <FieldError name="reason" />
            <button className={`${btn} s-btn--line`} type="submit">Cancel order</button>
          </ActionForm>
        </details>
      )}
    </div>
  );
}
