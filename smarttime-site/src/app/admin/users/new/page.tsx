import Link from "next/link";
import { requirePermission } from "@/server/auth/session";
import { createAccountAction } from "@/server/admin/actions";
import { DISTRICTS } from "@/server/auth/validation";
import { ActionForm, FieldError } from "@/components/admin/ActionForm";
import SecretResult from "@/components/admin/SecretResult";
import { PageHead } from "@/components/admin/ui";

export const metadata = { title: "New account" };

function Field({ id, label, name, hint, ...rest }: { id: string; label: string; name: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="s-field"><label htmlFor={id}>{label}</label><input id={id} name={name} {...rest} />{hint && <span className="o-sub">{hint}</span>}<FieldError name={name} /></div>
  );
}

/** Smarttime creates a reseller or supplier account: approved at once, with a temporary password shown once. */
export default async function NewAccount({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const sp = await searchParams;
  await requirePermission("users.manage", "/admin/users");
  const kind = sp.kind === "supplier" ? "supplier" : "reseller";
  return (
    <>
      <p style={{ marginBottom: ".8rem" }}><Link href="/admin/users">← Users</Link></p>
      <PageHead kicker="Users" title={kind === "reseller" ? "New reseller account" : "New supplier account"}
        lead="The account is approved at once. You get a temporary password to send them (e.g. on WhatsApp); they choose their own when they first sign in." />
      <nav className="d-tabs" aria-label="Account type" style={{ marginBottom: "1rem" }}>
        <Link href="/admin/users/new" aria-current={kind === "reseller" ? "page" : undefined}>Reseller</Link>
        <Link href="/admin/users/new?kind=supplier" aria-current={kind === "supplier" ? "page" : undefined}>Supplier</Link>
      </nav>
      <section className="p-card" style={{ maxWidth: 640 }}>
        <ActionForm action={createAccountAction} reset>
          <input type="hidden" name="kind" value={kind} />
          <Field id="na-name" label="Their name" name="fullName" autoComplete="off" maxLength={120} />
          <Field id="na-email" label="Email (they sign in with it)" name="email" type="email" autoComplete="off" maxLength={254} />
          <Field id="na-phone" label="Mobile" name="phone" inputMode="tel" placeholder="07X XXX XXXX" autoComplete="off" />
          {kind === "reseller" ? (
            <>
              <Field id="na-shop" label="Shop name" name="shopName" maxLength={60} />
              <Field id="na-handle" label="Shop link" name="handle" maxLength={40} placeholder="e.g. nimal-gadgets" hint="smarttime.lk/s/… : letters, numbers and hyphens." />
            </>
          ) : (
            <>
              <Field id="na-biz" label="Business name" name="businessName" maxLength={120} />
              <Field id="na-addr" label="Business address" name="address" maxLength={300} />
            </>
          )}
          <div className="s-field"><label htmlFor="na-district">District</label>
            <select id="na-district" name="district" defaultValue=""><option value="">Choose…</option>{DISTRICTS.map((d) => <option key={d} value={d}>{d}</option>)}</select></div>
          <div><button className="p-btn" type="submit">Create account</button></div>
          <SecretResult />
        </ActionForm>
      </section>
    </>
  );
}
