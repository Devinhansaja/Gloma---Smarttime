"use client";

import Link from "next/link";
import { useActionState } from "react";
import { registerSupplierAction } from "@/server/supplier/actions";
import { DISTRICTS } from "@/server/auth/validation";
import type { FormState } from "@/server/auth/actions";

const F = ({ id, name, label, err, hint, ...rest }: { id: string; name: string; label: React.ReactNode; err?: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) => (
  <div className="s-field">
    <label htmlFor={id}>{label}</label>
    <input id={id} name={name} aria-invalid={!!err} {...rest} />
    {err ? <span className="s-field__err" role="alert">{err}</span> : hint ? <span className="s-field__hint">{hint}</span> : null}
  </div>
);

export default function SupplierSignup() {
  const [s, action, pending] = useActionState(registerSupplierAction, {} as FormState);
  const f = s.fields ?? {}, v = s.values ?? {};
  return (
    <div className="s-auth__box">
      <p className="s-label">Suppliers</p>
      <h1 style={{ marginTop: ".4rem" }}>Supply products to Smarttime resellers</h1>
      <p>Create your supplier account. Smarttime reviews it, and you can sign in once it is approved. You can then add your business documents.</p>
      <form className="s-form" action={action} noValidate>
        <h2 className="s-label" style={{ marginTop: ".6rem" }}>Your business</h2>
        <F id="sp-biz" name="businessName" label="Business name" autoComplete="organization" defaultValue={v.businessName} err={f.businessName} />
        <F id="sp-legal" name="legalName" label={<>Registered name <span style={{ fontWeight: 400, color: "var(--muted)" }}>(if different)</span></>} defaultValue={v.legalName} err={f.legalName} />
        <F id="sp-reg" name="registrationNo" label={<>Business registration number <span style={{ fontWeight: 400, color: "var(--muted)" }}>(optional now)</span></>} defaultValue={v.registrationNo} err={f.registrationNo} />
        <div className="s-field">
          <label htmlFor="sp-district">District</label>
          <select id="sp-district" name="district" defaultValue={v.district ?? ""} aria-invalid={!!f.district}>
            <option value="">Choose…</option>
            {DISTRICTS.map((d) => <option key={d}>{d}</option>)}
          </select>
          {f.district && <span className="s-field__err" role="alert">{f.district}</span>}
        </div>
        <F id="sp-addr" name="address" label="Business address" autoComplete="street-address" defaultValue={v.address} err={f.address} />
        <h2 className="s-label" style={{ marginTop: ".6rem" }}>You</h2>
        <F id="sp-name" name="fullName" label="Your name" autoComplete="name" defaultValue={v.fullName} err={f.fullName} />
        <F id="sp-email" name="email" type="email" label="Email" autoComplete="email" defaultValue={v.email} err={f.email} hint="We send a link to confirm it." />
        <F id="sp-phone" name="phone" label="Mobile number" inputMode="tel" autoComplete="tel" placeholder="07X XXX XXXX" defaultValue={v.phone} err={f.phone} />
        <F id="sp-pw" name="password" type="password" label="Password" autoComplete="new-password" err={f.password} hint="At least 10 characters, with a number or symbol." />
        <label className="s-check">
          <input type="checkbox" name="acceptTerms" aria-invalid={!!f.acceptTerms} />
          <span>I agree to the Smarttime supplier terms and privacy notice. <em style={{ color: "var(--muted)" }}>(Draft: the final terms are being prepared.)</em></span>
        </label>
        {f.acceptTerms && <p className="s-field__err" role="alert">{f.acceptTerms}</p>}
        {s.error && <p className="s-field__err" role="alert">{s.error}</p>}
        <button className="s-btn s-btn--ink s-btn--block" type="submit" disabled={pending} aria-busy={pending}>{pending ? "Creating…" : "Create supplier account"}</button>
      </form>
      <p className="s-auth__alt">Already a supplier? <Link href="/signin">Sign in</Link> · Want to sell instead? <Link href="/create-shop">Create a shop</Link></p>
    </div>
  );
}
