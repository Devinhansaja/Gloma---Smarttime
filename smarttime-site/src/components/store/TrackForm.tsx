"use client";

import { useActionState } from "react";
import { trackLookupAction } from "@/server/logistics/actions";

/** Order number + phone: on a match the server sends the customer to their private order page. */
export default function TrackForm() {
  const [state, run, pending] = useActionState(trackLookupAction, {});
  const v = state.values ?? {};
  const f = state.fields ?? {};
  return (
    <form action={run} noValidate aria-busy={pending}>
      <div className="s-field">
        <label htmlFor="tr-ref">Order number</label>
        <input id="tr-ref" name="reference" defaultValue={v.reference} placeholder="ST-XXXXXXXX" autoCapitalize="characters" autoComplete="off" maxLength={20} aria-invalid={!!f.reference} />
        {f.reference && <span className="s-field__err">{f.reference}</span>}
      </div>
      <div className="s-field">
        <label htmlFor="tr-phone">Phone number</label>
        <input id="tr-phone" name="phone" defaultValue={v.phone} inputMode="tel" autoComplete="tel" placeholder="07X XXX XXXX" maxLength={20} aria-invalid={!!f.phone} />
        {f.phone && <span className="s-field__err">{f.phone}</span>}
      </div>
      {state.error && <p className="s-field__err" role="alert">{state.error}</p>}
      <button className="s-btn s-btn--ink s-btn--block" type="submit" disabled={pending}>{pending ? "Looking…" : "Track order"}</button>
    </form>
  );
}
