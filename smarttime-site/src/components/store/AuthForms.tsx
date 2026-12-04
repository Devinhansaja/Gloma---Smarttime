"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import Logo from "@/components/ui/Logo";
import { ArrowRight, Icon } from "@/components/ui/Icons";
import {
  changePasswordAction, checkHandleAction, forgotPasswordAction, verifyEmailAction, registerSellerAction, resendVerificationAction, resetPasswordAction, signInAction, verifyMfaAction,
  type FormState,
} from "@/server/auth/actions";
import { DISTRICTS, emailSchema, handleSchema, passwordSchema, phoneSchema, slugifyHandle } from "@/server/auth/validation";

export function AuthShell({ title, points, children }: { title: string; points: string[]; children: React.ReactNode }) {
  return (
    <div className="s-auth">
      <div className="s-auth__art">
        <img src="/posters/seller.webp?v=2" alt="" />
        <Link href="/" aria-label="Smarttime.lk home"><Logo tone="light" /></Link>
        <div>
          <h2>{title}</h2>
          <ul>{points.map((p) => <li key={p}><Icon id="check" size={18} /> {p}</li>)}</ul>
        </div>
        <span className="s-label" style={{ color: "rgba(255,255,255,.6)" }}>Smarttime.lk · Shop for everyone</span>
      </div>
      <main id="main" className="s-auth__panel">{children}</main>
    </div>
  );
}

const empty: FormState = {};

function Field({ id, label, error, hint, children }: { id: string; label: React.ReactNode; error?: string; hint?: React.ReactNode; children: React.ReactElement<React.InputHTMLAttributes<HTMLInputElement>> }) {
  return (
    <div className="s-field">
      <label htmlFor={id}>{label}</label>
      {children}
      {error ? <span id={`${id}-err`} className="s-field__err" role="alert">{error}</span> : hint ? <span id={`${id}-hint`} className="s-field__hint">{hint}</span> : null}
    </div>
  );
}

const Alert = ({ children, tone = "bad" }: { children: React.ReactNode; tone?: "bad" | "ok" }) => (
  <p className={tone === "ok" ? "s-ok" : "s-field__err"} role={tone === "ok" ? "status" : "alert"}>{children}</p>
);

const Submit = ({ pending, children }: { pending: boolean; children: React.ReactNode }) => (
  <button className="s-btn s-btn--ink s-btn--block" type="submit" disabled={pending} aria-busy={pending}>{pending ? "Please wait…" : children}</button>
);

export function SignIn({ next, notice }: { next?: string; notice?: string }) {
  const [state, action, pending] = useActionState(signInAction, empty);
  const f = state.fields ?? {};
  return (
    <div className="s-auth__box">
      <p className="s-label">Welcome back</p>
      <h1 style={{ marginTop: ".4rem" }}>Sign in</h1>
      <p>Resellers, suppliers and Smarttime staff all sign in here.</p>
      <form className="s-form" action={action} noValidate>
        {notice && <Alert tone="ok">{notice}</Alert>}
        <input type="hidden" name="next" value={next ?? ""} />
        <Field id="si-email" label="Email" error={f.email}>
          <input id="si-email" name="email" type="email" autoComplete="username" defaultValue={state.values?.email} aria-invalid={!!f.email} required />
        </Field>
        <Field id="si-pw" label="Password" error={f.password}>
          <input id="si-pw" name="password" type="password" autoComplete="current-password" aria-invalid={!!f.password} required />
        </Field>
        {state.error && <Alert>{state.error}</Alert>}
        {state.code === "unverified" && <p style={{ fontSize: ".88rem" }}><Link href={`/verify-email?email=${encodeURIComponent(state.values?.email ?? "")}`}>Send the confirmation link again</Link></p>}
        <Submit pending={pending}>Sign in</Submit>
        <p style={{ fontSize: ".88rem", textAlign: "center" }}><Link href="/forgot-password">Forgot your password?</Link></p>
      </form>
      <p className="s-auth__alt">New to Smarttime? <Link href="/create-shop">Create your own shop</Link></p>
    </div>
  );
}

const STEP_OF: Record<string, number> = { fullName: 0, email: 0, phone: 0, password: 0, shopName: 1, handle: 1, district: 1, acceptTerms: 2 };

export function CreateShop() {
  const [state, action, pending] = useActionState(registerSellerAction, empty);
  const [step, setStep] = useState(0);
  const [v, setV] = useState({ fullName: "", email: "", phone: "", password: "", shopName: "", handle: "", district: "" });
  const [handleEdited, setHandleEdited] = useState(false);
  const [local, setLocal] = useState<Record<string, string>>({});
  const [avail, setAvail] = useState<{ ok: boolean; message: string } | null>(null);
  const errs = { ...(state.fields ?? {}), ...local };
  const top = useRef<HTMLDivElement>(null);

  // A server-side error sends the user back to the step that has the field.
  useEffect(() => {
    const keys = Object.keys(state.fields ?? {});
    if (keys.length) setStep(Math.min(...keys.map((k) => STEP_OF[k] ?? 0)));
    if (state.values) setV((o) => ({ ...o, ...state.values }));
  }, [state]);

  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const val = e.target.value;
    setV((o) => ({ ...o, [k]: val, ...(k === "shopName" && !handleEdited ? { handle: slugifyHandle(val) } : {}) }));
    setLocal((o) => { const n = { ...o }; delete n[k]; if (k === "shopName") delete n.handle; return n; });
    if (k === "handle" || k === "shopName") setAvail(null);
  };

  // Live availability check for the shop link (debounced).
  useEffect(() => {
    if (step !== 1 || !v.handle) return;
    const t = setTimeout(() => { checkHandleAction(v.handle).then(setAvail).catch(() => setAvail(null)); }, 400);
    return () => clearTimeout(t);
  }, [v.handle, step]);

  const go = (n: number) => { setStep(n); top.current?.scrollIntoView({ block: "start" }); };

  const next0 = () => {
    const e: Record<string, string> = {};
    if (v.fullName.trim().length < 2) e.fullName = "Enter your name.";
    const em = emailSchema.safeParse(v.email); if (!em.success) e.email = em.error.issues[0].message;
    const ph = phoneSchema.safeParse(v.phone); if (!ph.success) e.phone = ph.error.issues[0].message;
    const pw = passwordSchema.safeParse(v.password); if (!pw.success) e.password = pw.error.issues[0].message;
    setLocal(e); if (!Object.keys(e).length) go(1);
  };
  const next1 = () => {
    const e: Record<string, string> = {};
    if (v.shopName.trim().length < 3) e.shopName = "Shop names need at least 3 characters.";
    const h = handleSchema.safeParse(v.handle); if (!h.success) e.handle = h.error.issues[0].message;
    else if (avail && !avail.ok) e.handle = avail.message;
    if (!v.district) e.district = "Choose your district.";
    setLocal(e); if (!Object.keys(e).length) go(2);
  };

  return (
    <div className="s-auth__box" ref={top}>
      <div className="s-progress" aria-hidden="true">{[0, 1, 2].map((i) => <span key={i} data-on={i <= step} />)}</div>
      <p className="s-label">Step {step + 1} of 3</p>
      <form className="s-form" action={action} noValidate onSubmit={(e) => { if (step < 2) { e.preventDefault(); if (step === 0) next0(); else next1(); } }}>
        <div style={{ display: step === 0 ? "grid" : "none", gap: "1rem" }}>
          <h1 style={{ marginTop: ".4rem" }}>Create your own shop</h1>
          <p>No stock to buy. Pick products, share them, and keep the profit. Smarttime approves new accounts before you can sign in.</p>
          <Field id="cs-name" label="Your name" error={errs.fullName}><input id="cs-name" name="fullName" autoComplete="name" value={v.fullName} onChange={set("fullName")} aria-invalid={!!errs.fullName} /></Field>
          <Field id="cs-email" label="Email" error={errs.email} hint="We send a link to confirm it."><input id="cs-email" name="email" type="email" autoComplete="email" value={v.email} onChange={set("email")} aria-invalid={!!errs.email} /></Field>
          <Field id="cs-phone" label="Mobile number" error={errs.phone}><input id="cs-phone" name="phone" inputMode="tel" autoComplete="tel" placeholder="07X XXX XXXX" value={v.phone} onChange={set("phone")} aria-invalid={!!errs.phone} /></Field>
          <Field id="cs-pw" label="Password" error={errs.password} hint="At least 10 characters, with a number or symbol."><input id="cs-pw" name="password" type="password" autoComplete="new-password" value={v.password} onChange={set("password")} aria-invalid={!!errs.password} /></Field>
          <button className="s-btn s-btn--ink s-btn--block" type="button" onClick={next0}>Continue <ArrowRight size={16} /></button>
        </div>

        <div style={{ display: step === 1 ? "grid" : "none", gap: "1rem" }}>
          <h1 style={{ marginTop: ".4rem" }}>Name your shop</h1>
          <p>Customers see this name. The link is how they find you.</p>
          <Field id="cs-shop" label="Shop name" error={errs.shopName}><input id="cs-shop" name="shopName" value={v.shopName} onChange={set("shopName")} placeholder="e.g. Nadee Online Mart" aria-invalid={!!errs.shopName} /></Field>
          <Field id="cs-handle" label="Shop link" error={errs.handle} hint={avail ? <span style={{ color: avail.ok ? "var(--good)" : "var(--bad)" }}>{avail.message}</span> : "Letters, numbers and hyphens."}>
            <input id="cs-handle" name="handle" value={v.handle} onChange={(e) => { setHandleEdited(true); set("handle")(e); }} aria-invalid={!!errs.handle} autoCapitalize="none" spellCheck={false} />
          </Field>
          <div className="s-linkprev"><Icon id="link" size={16} /> smarttime.lk/s/{v.handle || "your-shop"}</div>
          <div className="s-field">
            <label htmlFor="cs-district">District</label>
            <select id="cs-district" name="district" value={v.district} onChange={set("district")} aria-invalid={!!errs.district}>
              <option value="">Choose…</option>
              {DISTRICTS.map((d) => <option key={d}>{d}</option>)}
            </select>
            {errs.district && <span className="s-field__err" role="alert">{errs.district}</span>}
          </div>
          <div style={{ display: "flex", gap: ".6rem" }}>
            <button className="s-btn s-btn--line" type="button" onClick={() => go(0)}>Back</button>
            <button className="s-btn s-btn--ink" type="button" style={{ flex: 1 }} onClick={next1}>Continue</button>
          </div>
        </div>

        <div style={{ display: step === 2 ? "grid" : "none", gap: "1rem" }}>
          <h1 style={{ marginTop: ".4rem" }}>Check and create</h1>
          <dl className="s-review">
            <div><dt>Name</dt><dd>{v.fullName}</dd></div>
            <div><dt>Email</dt><dd>{v.email}</dd></div>
            <div><dt>Mobile</dt><dd>{v.phone}</dd></div>
            <div><dt>Shop</dt><dd>{v.shopName}</dd></div>
            <div><dt>Link</dt><dd className="mono">/s/{v.handle}</dd></div>
            <div><dt>District</dt><dd>{v.district}</dd></div>
          </dl>
          <label className="s-check">
            <input type="checkbox" name="acceptTerms" aria-invalid={!!errs.acceptTerms} />
            <span>I agree to the Smarttime reseller terms and privacy notice. <em style={{ color: "var(--muted)" }}>(Draft: the final terms are being prepared.)</em></span>
          </label>
          {errs.acceptTerms && <Alert>{errs.acceptTerms}</Alert>}
          {state.error && <Alert>{state.error}</Alert>}
          <div style={{ display: "flex", gap: ".6rem" }}>
            <button className="s-btn s-btn--line" type="button" onClick={() => go(1)}>Back</button>
            <button className="s-btn s-btn--ink" type="submit" style={{ flex: 1 }} disabled={pending} aria-busy={pending}>{pending ? "Creating…" : "Create my shop"}</button>
          </div>
        </div>
      </form>
      <p className="s-auth__alt">Already selling? <Link href="/signin">Sign in</Link></p>
    </div>
  );
}

export function ResendVerification({ email }: { email?: string }) {
  const [state, action, pending] = useActionState(resendVerificationAction, empty);
  if (state.done) return <Alert tone="ok">If that account is waiting for confirmation, a new link is on its way.</Alert>;
  return (
    <form className="s-form" action={action} noValidate>
      <Field id="rv-email" label="Email" error={state.fields?.email}><input id="rv-email" name="email" type="email" autoComplete="email" defaultValue={email} /></Field>
      <button className="s-btn s-btn--line s-btn--block" type="submit" disabled={pending}>{pending ? "Sending…" : "Send the link again"}</button>
    </form>
  );
}

export function ForgotPassword() {
  const [state, action, pending] = useActionState(forgotPasswordAction, empty);
  return (
    <div className="s-auth__box">
      <p className="s-label">Account help</p>
      <h1 style={{ marginTop: ".4rem" }}>Reset your password</h1>
      {state.done ? (
        <Alert tone="ok">If an account uses that email, we have sent a reset link. It works for one hour.</Alert>
      ) : (
        <form className="s-form" action={action} noValidate>
          <p>Enter your account email. We will send you a link to choose a new password.</p>
          <Field id="fp-email" label="Email" error={state.fields?.email}><input id="fp-email" name="email" type="email" autoComplete="email" /></Field>
          <Submit pending={pending}>Send reset link</Submit>
        </form>
      )}
      <p className="s-auth__alt"><Link href="/signin">Back to sign in</Link></p>
    </div>
  );
}

export function ResetPassword({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetPasswordAction, empty);
  const f = state.fields ?? {};
  return (
    <div className="s-auth__box">
      <p className="s-label">Account help</p>
      <h1 style={{ marginTop: ".4rem" }}>Choose a new password</h1>
      <form className="s-form" action={action} noValidate>
        <input type="hidden" name="token" value={token} />
        <Field id="rp-pw" label="New password" error={f.password} hint="At least 10 characters, with a number or symbol."><input id="rp-pw" name="password" type="password" autoComplete="new-password" /></Field>
        <Field id="rp-confirm" label="Type it again" error={f.confirm}><input id="rp-confirm" name="confirm" type="password" autoComplete="new-password" /></Field>
        {state.error && <Alert>{state.error} <Link href="/forgot-password">Get a new link</Link></Alert>}
        <Submit pending={pending}>Save password</Submit>
        <p style={{ fontSize: ".85rem", color: "var(--muted)" }}>This signs you out on every device.</p>
      </form>
    </div>
  );
}

/** Signed-in person choosing their own password, e.g. after a temporary one from Smarttime. */
export function ChangePassword({ forced }: { forced: boolean }) {
  const [state, action, pending] = useActionState(changePasswordAction, empty);
  const f = state.fields ?? {};
  return (
    <div className="s-auth__box">
      <p className="s-label">Your account</p>
      <h1 style={{ marginTop: ".4rem" }}>{forced ? "Choose your own password" : "Change your password"}</h1>
      {forced && <p>You signed in with a temporary password from Smarttime. Choose a password only you know to continue.</p>}
      <form className="s-form" action={action} noValidate>
        <Field id="cp-pw" label="New password" error={f.password} hint="At least 10 characters, with a number or symbol."><input id="cp-pw" name="password" type="password" autoComplete="new-password" /></Field>
        <Field id="cp-confirm" label="Type it again" error={f.confirm}><input id="cp-confirm" name="confirm" type="password" autoComplete="new-password" /></Field>
        {state.error && <Alert>{state.error}</Alert>}
        <Submit pending={pending}>Save password</Submit>
        <p style={{ fontSize: ".85rem", color: "var(--muted)" }}>This signs you out on your other devices.</p>
      </form>
    </div>
  );
}

export function MfaForm({ enroll }: { enroll?: { secret: string; url: string } }) {
  const [state, action, pending] = useActionState(verifyMfaAction, empty);
  return (
    <form className="s-form" action={action} noValidate>
      {enroll && (
        <ol className="s-steps">
          <li>Open an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password…).</li>
          <li>Add an account with this setup key:
            <code className="s-secret" aria-label="Setup key">{enroll.secret.replace(/(.{4})/g, "$1 ").trim()}</code>
            <a href={enroll.url} style={{ fontSize: ".85rem" }}>Open in an authenticator app on this device</a>
          </li>
          <li>Type the 6-digit code it shows.</li>
        </ol>
      )}
      <Field id="mfa-code" label="6-digit code" error={state.fields?.code}>
        <input id="mfa-code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} pattern="\d{6}" className="mono" />
      </Field>
      {state.error && <Alert>{state.error}</Alert>}
      <Submit pending={pending}>{enroll ? "Turn on and continue" : "Verify"}</Submit>
    </form>
  );
}

export function VerifyEmailButton({ token }: { token: string }) {
  const [state, action, pending] = useActionState(verifyEmailAction, empty);
  return (
    <form className="s-form" action={action}>
      <input type="hidden" name="token" value={token} />
      {state.error && <Alert>{state.error}</Alert>}
      <Submit pending={pending}>Confirm my email</Submit>
    </form>
  );
}
