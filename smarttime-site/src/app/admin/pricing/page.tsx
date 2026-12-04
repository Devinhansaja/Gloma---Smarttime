import { asc, eq } from "drizzle-orm";
import { requirePermission } from "@/server/auth/session";
import { actorOf } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import { organizations, productVariants, products } from "@/server/db/schema";
import { listCategories } from "@/server/catalog/service";
import { listRules, pricer } from "@/server/pricing/service";
import { endRuleAction, setRuleAction } from "@/server/pricing/actions";
import { formatPercent } from "@/server/pricing/engine";
import { formatLkr } from "@/server/lib/money";
import { ActionForm, FieldError } from "@/components/admin/ActionForm";
import { staffCan } from "@/server/auth/rbac";
import { deliverySettings } from "@/server/orders/service";
import { deliverySettingsAction } from "@/server/orders/actions";
import { Empty, fmtDateTime, PageHead } from "@/components/admin/ui";

export const metadata = { title: "Pricing" };

const SCOPE = { global: "Everything", category: "Category", supplier: "Supplier" } as const;

export default async function Pricing({ searchParams }: { searchParams: Promise<{ history?: string }> }) {
  const auth = await requirePermission("pricing.manage", "/admin/pricing");
  const { history } = await searchParams;
  const db = await getDb();
  const actor = actorOf(auth);
  const [rules, cats, orgs, pr, approved, delivery] = await Promise.all([
    listRules(db, actor, { ended: !!history }),
    listCategories(db),
    db.select({ id: organizations.id, name: organizations.name }).from(organizations).where(eq(organizations.status, "approved")).orderBy(asc(organizations.name)),
    pricer(db),
    db.selectDistinct({ id: products.id, org: products.organizationId, cat: products.categoryId })
      .from(products).innerJoin(productVariants, eq(productVariants.productId, products.id))
      .where(eq(products.status, "approved")),
    deliverySettings(db),
  ]);
  const canSettings = staffCan(auth.grants, "settings.manage");
  const rupees = (c: number | null) => (c == null ? "" : String(c / 100));
  const unpriced = approved.filter((p) => !pr.ruleFor(p.org, p.cat)).length;
  const amount = (r: (typeof rules)[number]) => r.feeType === "fixed"
    ? `${formatLkr(r.fixedCents ?? 0)} per unit`
    : `${formatPercent(r.percentBp ?? 0)} of supplier price${r.minFeeCents != null ? `, at least ${formatLkr(r.minFeeCents)}` : ""}${r.maxFeeCents != null ? `, at most ${formatLkr(r.maxFeeCents)}` : ""}`;

  return (
    <>
      <PageHead kicker="Admin" title="Pricing"
        lead="Smarttime's margin on top of each supplier price. Smart Price = supplier price + margin; it is what sellers pay. The most specific rule wins: supplier, then category (or its parent), then everything." />
      {unpriced > 0 && (
        <div className="s-note" style={{ marginBottom: "1rem", background: "var(--bad-bg)", color: "var(--bad)" }}>
          <span><b>{unpriced} approved product{unpriced === 1 ? " has" : "s have"} no Smart Price.</b> Sellers can&apos;t add them until a rule covers them.</span>
        </div>
      )}
      <div className="p-grid">
        <section className="p-card" aria-labelledby="rules-h">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "1rem", flexWrap: "wrap" }}>
            <h2 id="rules-h">{history ? "All rules, including ended" : "Active rules"}</h2>
            <a href={history ? "/admin/pricing" : "/admin/pricing?history=1"} style={{ textDecoration: "underline", fontSize: ".88rem" }}>{history ? "Show active only" : "Show history"}</a>
          </div>
          {rules.length === 0 ? <Empty>No pricing rules yet. Until one exists, no product has a Smart Price and sellers can&apos;t add products.</Empty> : (
            <div className="p-scroll">
              <table className="p-table">
                <thead><tr><th>Applies to</th><th>Margin</th><th>From</th><th>{history ? "Until" : ""}</th></tr></thead>
                <tbody>
                  {rules.map((r) => (
                    <tr key={r.id}>
                      <td><b>{SCOPE[r.scope]}</b>{r.categoryName ? `: ${r.categoryName}` : ""}{r.supplierName ? `: ${r.supplierName}` : ""}{r.note && <><br /><span style={{ color: "var(--muted)", fontSize: ".84rem" }}>{r.note}</span></>}</td>
                      <td className="mono">{amount(r)}</td>
                      <td style={{ whiteSpace: "nowrap" }}>{fmtDateTime(r.startsAt)}</td>
                      <td style={{ whiteSpace: "nowrap" }}>{r.endedAt ? fmtDateTime(r.endedAt) : (
                        <ActionForm action={endRuleAction} className="" confirmText="End this rule? Products it covers fall back to a broader rule, or lose their Smart Price.">
                          <input type="hidden" name="ruleId" value={r.id} />
                          <button className="p-btn p-btn--line p-btn--sm" type="submit">End</button>
                        </ActionForm>
                      )}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p style={{ color: "var(--muted)", fontSize: ".85rem", marginTop: "1rem" }}>
            Rules are never edited. Setting a new rule for the same target ends the old one, so changes apply from now on and the history stays.
            Orders (from the next phase) keep the prices they were placed at.
          </p>
        </section>
        <aside className="p-card" aria-labelledby="new-h">
          <h2 id="new-h">Set a rule</h2>
          <ActionForm action={setRuleAction} success="Rule saved. It applies from now on." reset>
            <div className="s-field"><label htmlFor="pr-scope">Applies to</label>
              <select id="pr-scope" name="scope" defaultValue="global">
                <option value="global">Everything (default rule)</option><option value="category">One category</option><option value="supplier">One supplier</option>
              </select></div>
            <div className="s-field"><label htmlFor="pr-cat">Category <span style={{ fontWeight: 400, color: "var(--muted)" }}>(for a category rule)</span></label>
              <select id="pr-cat" name="categoryId"><option value="">—</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select><FieldError name="categoryId" /></div>
            <div className="s-field"><label htmlFor="pr-org">Supplier <span style={{ fontWeight: 400, color: "var(--muted)" }}>(for a supplier rule)</span></label>
              <select id="pr-org" name="organizationId"><option value="">—</option>{orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select><FieldError name="organizationId" /></div>
            <div className="p-row">
              <div className="s-field"><label htmlFor="pr-type">Type</label>
                <select id="pr-type" name="feeType" defaultValue="fixed"><option value="fixed">Fixed rupees</option><option value="percent">Percentage</option></select></div>
              <div className="s-field"><label htmlFor="pr-amount">Margin</label><input id="pr-amount" name="amount" inputMode="decimal" placeholder="Rs or %" /><FieldError name="amount" /></div>
            </div>
            <div className="p-row">
              <div className="s-field"><label htmlFor="pr-min">Lowest margin (Rs)</label><input id="pr-min" name="minFee" inputMode="decimal" placeholder="percentage only" /><FieldError name="minFee" /></div>
              <div className="s-field"><label htmlFor="pr-max">Highest margin (Rs)</label><input id="pr-max" name="maxFee" inputMode="decimal" placeholder="percentage only" /><FieldError name="maxFee" /></div>
            </div>
            <div className="s-field"><label htmlFor="pr-note">Note <span style={{ fontWeight: 400, color: "var(--muted)" }}>(why, for the record)</span></label><input id="pr-note" name="note" maxLength={300} /></div>
            <div><button className="p-btn" type="submit">Save rule</button></div>
          </ActionForm>
        </aside>
      </div>

      <section className="p-card" aria-labelledby="del-h" style={{ marginTop: "1.2rem" }}>
        <h2 id="del-h">Delivery</h2>
        <p className="lp-foot" style={{ marginTop: 0 }}>
          Courier cost is what one parcel costs to send; an order from two suppliers is two parcels. It comes off the seller&apos;s estimated earnings.
          The delivery charge is what the customer pays on top of the products, once per seller order. Orders stay closed until both are set.
        </p>
        {(delivery.costCents == null || delivery.chargeCents == null) && (
          <div className="s-note" style={{ margin: ".6rem 0", background: "var(--bad-bg)", color: "var(--bad)" }}>
            <span><b>Ordering is closed.</b> Set both delivery figures to open checkout and manual orders.</span>
          </div>
        )}
        <p style={{ fontSize: ".9rem" }}>
          Now: courier cost <b className="mono">{delivery.costCents == null ? "not set" : formatLkr(delivery.costCents)}</b> per parcel ·
          customer charge <b className="mono">{delivery.chargeCents == null ? "not set" : delivery.chargeCents === 0 ? "free" : formatLkr(delivery.chargeCents)}</b> per order
        </p>
        {canSettings ? (
          <ActionForm action={deliverySettingsAction} success="Delivery figures saved. New orders use them; placed orders keep theirs.">
            <div className="p-row">
              <div className="s-field"><label htmlFor="dl-cost">Courier cost per parcel (Rs)</label><input id="dl-cost" name="cost" inputMode="decimal" defaultValue={rupees(delivery.costCents)} required /><FieldError name="cost" /></div>
              <div className="s-field"><label htmlFor="dl-charge">Delivery charge to the customer (Rs)</label><input id="dl-charge" name="charge" inputMode="decimal" defaultValue={rupees(delivery.chargeCents)} placeholder="0 for free delivery" required /><FieldError name="charge" /></div>
            </div>
            <div><button className="p-btn" type="submit">Save delivery figures</button></div>
          </ActionForm>
        ) : <p className="o-sub">Changing these needs the settings permission.</p>}
      </section>
    </>
  );
}
