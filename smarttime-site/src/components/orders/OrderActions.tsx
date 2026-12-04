/** Confirm, hold, resume and cancel buttons for one order (seller hub and admin). Only the steps the order allows are shown. */
import { ActionForm, FieldError } from "@/components/admin/ActionForm";
import { orderAction } from "@/server/orders/actions";
import { anyDispatched, canOrder, type GroupStatus, type OrderStatus } from "@/server/orders/machine";

export default function OrderActions({ orderId, status, groups, btn = "s-btn s-btn--sm" }: { orderId: string; status: OrderStatus; groups: GroupStatus[]; btn?: string }) {
  const id = <input type="hidden" name="orderId" value={orderId} />;
  const canCancel = canOrder("cancel", status) && !anyDispatched(groups);
  if (!canOrder("confirm", status) && !canOrder("hold", status) && status !== "on_hold" && !canCancel) return null;
  return (
    <div className="o-acts">
      {canOrder("confirm", status) && (
        <ActionForm action={orderAction} className="" success="Confirmed.">
          {id}<input type="hidden" name="op" value="confirm" />
          <button className={`${btn} s-btn--ink`} type="submit">{status === "out_of_stock" ? "Try confirming again" : "Confirm order"}</button>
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
