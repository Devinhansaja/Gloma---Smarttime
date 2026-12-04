/** Small presentational pieces shared by the admin and supplier portals (server-safe). */
import Link from "next/link";

const TONE: Record<string, "ok" | "warn" | "bad" | "muted" | "info"> = {
  approved: "ok", active: "ok",
  pending_review: "info", under_review: "info", pending_approval: "info",
  pending_verification: "warn", draft: "muted",
  rejected: "bad", suspended: "bad", disabled: "bad", archived: "muted", closed: "muted",
};
const LABEL: Record<string, string> = {
  pending_review: "In review", under_review: "In review", pending_approval: "Awaiting approval", pending_verification: "Not submitted",
};

export function Status({ value }: { value: string }) {
  return <span className={`p-pill p-pill--${TONE[value] ?? "muted"}`}>{LABEL[value] ?? value.replace(/_/g, " ")}</span>;
}

export function PageHead({ kicker, title, lead, actions }: { kicker: string; title: string; lead?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <header className="p-head">
      <div>
        <p className="s-label">{kicker}</p>
        <h1>{title}</h1>
        {lead && <p className="p-lead">{lead}</p>}
      </div>
      {actions && <div className="p-head__acts">{actions}</div>}
    </header>
  );
}

export function Tabs({ items, current }: { items: { href: string; label: string; key: string }[]; current: string }) {
  return (
    <nav className="p-tabs" aria-label="Filter">
      {items.map((t) => <Link key={t.key} href={t.href} aria-current={t.key === current ? "page" : undefined}>{t.label}</Link>)}
    </nav>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="p-empty">{children}</div>;
}

export const fmtDateTime = (d: Date | null | undefined) =>
  d ? new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" }).format(d) : "—";
export const fmtDate = (d: Date | null | undefined) =>
  d ? new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Asia/Colombo" }).format(d) : "—";
export const fmtBytes = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
