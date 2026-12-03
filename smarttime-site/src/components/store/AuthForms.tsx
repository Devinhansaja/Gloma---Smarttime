"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Logo from "@/components/ui/Logo";
import { ArrowRight, Icon } from "@/components/ui/Icons";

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

const Preview = () => (
  <div className="s-note" style={{ marginTop: "1rem" }}>
    <Icon id="shield" size={18} />
    <span><b>Preview:</b> accounts are not connected yet. Nothing you type here is sent or stored.</span>
  </div>
);

export function SignIn() {
  const router = useRouter();
  const [err, setErr] = useState("");
  return (
    <div className="s-auth__box">
      <p className="s-label">Welcome back</p>
      <h1 style={{ marginTop: ".4rem" }}>Sign in to your shop</h1>
      <p>Track orders, see your profit and get paid.</p>
      <form
        className="s-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          if (!String(fd.get("id") || "").trim() || !String(fd.get("pw") || "")) { setErr("Enter your email or mobile number and your password."); return; }
          // Preview: nothing is checked or sent. Clear the fields and open the sample seller hub.
          e.currentTarget.reset();
          setErr("");
          router.push("/seller");
        }}
      >
        <div className="s-field">
          <label htmlFor="si-id">Email or mobile number</label>
          <input id="si-id" name="id" autoComplete="username" />
        </div>
        <div className="s-field">
          <label htmlFor="si-pw">Password</label>
          <input id="si-pw" name="pw" type="password" autoComplete="current-password" />
        </div>
        {err && <p className="s-field__err" role="alert">{err}</p>}
        <button className="s-btn s-btn--ink s-btn--block" type="submit">Sign in</button>
        <Preview />
      </form>
      <p className="s-auth__alt">New to Smarttime? <Link href="/create-shop">Create your own shop</Link></p>
    </div>
  );
}

const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

export function CreateShop() {
  const [step, setStep] = useState(0);
  const [me, setMe] = useState({ name: "", phone: "", email: "" });
  const [shop, setShop] = useState("");
  const [err, setErr] = useState("");
  const handle = slugify(shop) || "your-shop";

  return (
    <div className="s-auth__box">
      <div className="s-progress" aria-hidden="true">{[0, 1, 2].map((i) => <span key={i} data-on={i <= step} />)}</div>
      <p className="s-label">Step {step + 1} of 3</p>

      {step === 0 && (
        <>
          <h1 style={{ marginTop: ".4rem" }}>Create your own shop</h1>
          <p>No stock to buy. Pick products, share them, and keep the profit.</p>
          <form className="s-form" noValidate onSubmit={(e) => {
            e.preventDefault();
            if (me.name.trim().length < 2) return setErr("Enter your name.");
            if (!/^(?:\+94|0)7\d{8}$/.test(me.phone.replace(/[\s-]/g, ""))) return setErr("Enter a Sri Lankan mobile number, e.g. 07X XXX XXXX.");
            setErr(""); setStep(1);
          }}>
            <div className="s-field"><label htmlFor="cs-name">Your name</label><input id="cs-name" autoComplete="name" value={me.name} onChange={(e) => setMe({ ...me, name: e.target.value })} /></div>
            <div className="s-field"><label htmlFor="cs-phone">Mobile number</label><input id="cs-phone" inputMode="tel" autoComplete="tel" placeholder="07X XXX XXXX" value={me.phone} onChange={(e) => setMe({ ...me, phone: e.target.value })} /></div>
            <div className="s-field"><label htmlFor="cs-email">Email <span style={{ fontWeight: 400, color: "var(--muted)" }}>(optional)</span></label><input id="cs-email" type="email" autoComplete="email" value={me.email} onChange={(e) => setMe({ ...me, email: e.target.value })} /></div>
            {err && <p className="s-field__err" role="alert">{err}</p>}
            <button className="s-btn s-btn--ink s-btn--block" type="submit">Continue <ArrowRight size={16} /></button>
            <Preview />
          </form>
        </>
      )}

      {step === 1 && (
        <>
          <h1 style={{ marginTop: ".4rem" }}>Name your shop</h1>
          <p>Customers see this name. It also becomes your shop link.</p>
          <form className="s-form" noValidate onSubmit={(e) => {
            e.preventDefault();
            if (shop.trim().length < 3) return setErr("Shop names need at least 3 characters.");
            setErr(""); setStep(2);
          }}>
            <div className="s-field">
              <label htmlFor="cs-shop">Shop name</label>
              <input id="cs-shop" value={shop} onChange={(e) => setShop(e.target.value)} placeholder="e.g. Nadee Online Mart" aria-describedby="cs-link" />
            </div>
            <div id="cs-link" className="s-linkprev"><Icon id="link" size={16} /> smarttime.lk/s/{handle}</div>
            {err && <p className="s-field__err" role="alert">{err}</p>}
            <div style={{ display: "flex", gap: ".6rem" }}>
              <button className="s-btn s-btn--line" type="button" onClick={() => setStep(0)}>Back</button>
              <button className="s-btn s-btn--ink" type="submit" style={{ flex: 1 }}>Continue</button>
            </div>
          </form>
        </>
      )}

      {step === 2 && (
        <>
          <h1 style={{ marginTop: ".4rem" }}>{shop.trim() || "Your shop"} is ready to set up</h1>
          <p>In the live version, your shop would be created here.</p>
          <div className="s-note"><Icon id="shield" size={18} /><span><b>Preview:</b> sign-up is not connected yet, so no account or shop was created and your details were not sent.</span></div>
          <ol className="s-details" style={{ marginTop: "1.2rem" }}>
            <li><span>01</span>Pick products in the catalogue: each one shows your Smart Price and profit.</li>
            <li><span>02</span>Share them on Facebook and WhatsApp.</li>
            <li><span>03</span>Track every order to Delivered, and get your profit paid out.</li>
          </ol>
          <div style={{ display: "grid", gap: ".6rem", marginTop: "1.4rem" }}>
            <Link className="s-btn s-btn--ink s-btn--block" href="/seller">Explore the seller hub (sample data)</Link>
            <Link className="s-btn s-btn--line s-btn--block" href="/shop">Browse the catalogue</Link>
          </div>
        </>
      )}
      <p className="s-auth__alt">Already selling? <Link href="/signin">Sign in</Link></p>
    </div>
  );
}
