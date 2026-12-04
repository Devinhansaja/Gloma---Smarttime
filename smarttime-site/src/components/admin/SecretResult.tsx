"use client";

import { useState } from "react";
import { useFormResult } from "./ActionForm";

/**
 * Shows the email and temporary password an action just returned, once. It isn't stored anywhere readable: if it is
 * lost, issue a new one. Copy it and send it to the person (e.g. on WhatsApp); they must change it when they sign in.
 */
export default function SecretResult() {
  const s = useFormResult();
  const [copied, setCopied] = useState(false);
  const email = s.values?.email, password = s.values?.password;
  if (!s.done || !password) return null;
  const text = `Smarttime sign-in\nEmail: ${email}\nTemporary password: ${password}\nSign in at ${typeof window === "undefined" ? "" : window.location.origin}/signin and choose your own password.`;
  return (
    <div className="sec-box" role="status">
      <p className="sec-box__title">Send these to them now. The password is shown only this once.</p>
      <dl>
        <dt>Email</dt><dd className="mono">{email}</dd>
        <dt>Temporary password</dt><dd className="mono sec-box__pw">{password}</dd>
      </dl>
      <button className="p-btn p-btn--sm" type="button" onClick={() => navigator.clipboard?.writeText(text).then(() => setCopied(true))}>{copied ? "Copied" : "Copy sign-in details"}</button>
      <p className="o-sub">They must choose their own password when they first sign in.</p>
    </div>
  );
}
