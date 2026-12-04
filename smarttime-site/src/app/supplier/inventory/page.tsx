import { supplierContext } from "@/server/auth/current";
import { inventoryFor, listWarehouses, movementsFor } from "@/server/inventory/service";
import { adjustStockAction, saveWarehouseAction } from "@/server/inventory/actions";
import { DISTRICTS } from "@/server/auth/validation";
import { ActionForm, FieldError } from "@/components/admin/ActionForm";
import { Empty, fmtDateTime, PageHead } from "@/components/admin/ui";

export const metadata = { title: "Inventory" };
const REASON: Record<string, string> = { opening: "Opening stock", receipt: "Stock received", adjustment: "Count adjustment", damage: "Damaged / lost", correction: "Correction", import: "CSV import", transfer_in: "Transfer in", transfer_out: "Transfer out", dispatch: "Order dispatched" };

export default async function Inventory() {
  const { actor, org, db } = await supplierContext();
  const [whs, rows, moves] = await Promise.all([listWarehouses(db, actor, org.id), inventoryFor(db, actor, org.id), movementsFor(db, actor, org.id, 30)]);
  const active = whs.filter((w) => w.active);
  // One line per variant, one column per warehouse.
  const variants = new Map<string, { sku: string; product: string; option: string; stock: Map<string, { onHand: number; reserved: number }> }>();
  for (const r of rows) {
    const v = variants.get(r.variantId) ?? { sku: r.sku, product: r.productName, option: r.optionLabel, stock: new Map() };
    if (r.warehouseId) v.stock.set(r.warehouseId, { onHand: r.onHand ?? 0, reserved: r.reserved ?? 0 });
    variants.set(r.variantId, v);
  }
  const canManage = actor.grants.some((g) => g.organizationId === org.id && ["supplier_owner", "supplier_staff", "warehouse_operator"].includes(g.role));
  return (
    <>
      <PageHead kicker="Supplier" title="Inventory" lead="Stock you hold for Smarttime orders. Every change is recorded and stock can never go below zero or below what is reserved for orders." />
      <div className="p-grid">
        <section className="p-card" aria-labelledby="stock-h">
          <h2 id="stock-h">Stock on hand</h2>
          {variants.size === 0 ? <Empty>Add products first; their variants appear here.</Empty> : active.length === 0 ? <Empty>Add a warehouse to start recording stock.</Empty> : (
            <div className="p-scroll">
              <table className="p-table">
                <thead><tr><th>Product</th><th>SKU</th>{active.map((w) => <th key={w.id} className="num" title={w.name}>{w.code}</th>)}<th className="num">Total</th></tr></thead>
                <tbody>
                  {[...variants.entries()].map(([id, v]) => {
                    const total = active.reduce((s, w) => s + (v.stock.get(w.id)?.onHand ?? 0), 0);
                    return (
                      <tr key={id}>
                        <td>{v.product}{v.option && <span style={{ color: "var(--muted)" }}> · {v.option}</span>}</td>
                        <td className="mono">{v.sku}</td>
                        {active.map((w) => { const s = v.stock.get(w.id); return <td key={w.id} className="num mono">{s ? s.onHand : 0}{s?.reserved ? <span style={{ color: "var(--muted)" }}> ({s.reserved} held)</span> : null}</td>; })}
                        <td className="num mono"><b>{total}</b></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {canManage && variants.size > 0 && active.length > 0 && (
            <div style={{ marginTop: "1.2rem" }}>
              <h3 className="s-label" style={{ marginBottom: ".6rem" }}>Record a change</h3>
              <ActionForm action={adjustStockAction} reset>
                <div className="p-row">
                  <div className="s-field"><label htmlFor="adj-v">Product variant</label>
                    <select id="adj-v" name="variantId">{[...variants.entries()].map(([id, v]) => <option key={id} value={id}>{v.sku} · {v.product}{v.option ? ` (${v.option})` : ""}</option>)}</select></div>
                  <div className="s-field"><label htmlFor="adj-w">Warehouse</label>
                    <select id="adj-w" name="warehouseId">{active.map((w) => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}</select></div>
                </div>
                <div className="p-row">
                  <div className="s-field"><label htmlFor="adj-dir">Change</label>
                    <select id="adj-dir" name="direction"><option value="add">Add to stock</option><option value="remove">Remove from stock</option></select></div>
                  <div className="s-field"><label htmlFor="adj-q">Quantity</label><input id="adj-q" name="quantity" inputMode="numeric" /><FieldError name="quantity" /></div>
                  <div className="s-field"><label htmlFor="adj-r">Reason</label>
                    <select id="adj-r" name="reason">{["receipt", "opening", "adjustment", "damage", "correction"].map((r) => <option key={r} value={r}>{REASON[r]}</option>)}</select></div>
                </div>
                <div className="s-field"><label htmlFor="adj-n">Note <span style={{ fontWeight: 400, color: "var(--muted)" }}>(required for adjustments, damage and corrections)</span></label><input id="adj-n" name="note" maxLength={300} /><FieldError name="note" /></div>
                <FieldError name="delta" />
                <div><button className="p-btn" type="submit">Save change</button></div>
              </ActionForm>
            </div>
          )}
        </section>
        <aside>
          <section className="p-card" aria-labelledby="wh-h">
            <h2 id="wh-h">Warehouses</h2>
            {whs.length === 0 ? <p style={{ marginBottom: "1rem" }}>None yet.</p> : (
              <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: ".5rem", marginBottom: "1rem" }}>
                {whs.map((w) => <li key={w.id}><b className="mono">{w.code}</b> · {w.name}{w.district ? `, ${w.district}` : ""}{!w.active && " (inactive)"}</li>)}
              </ul>
            )}
            {canManage && (
              <ActionForm action={saveWarehouseAction} success="Warehouse added." reset>
                <input type="hidden" name="organizationId" value={org.id} />
                <div className="p-row">
                  <div className="s-field"><label htmlFor="wh-code">Code</label><input id="wh-code" name="code" placeholder="MAIN" maxLength={16} className="mono" style={{ textTransform: "uppercase" }} /><FieldError name="code" /></div>
                  <div className="s-field"><label htmlFor="wh-name">Name</label><input id="wh-name" name="name" placeholder="Main store" /><FieldError name="name" /></div>
                </div>
                <div className="s-field"><label htmlFor="wh-d">District</label><select id="wh-d" name="district"><option value="">Choose…</option>{DISTRICTS.map((d) => <option key={d}>{d}</option>)}</select></div>
                <div className="s-field"><label htmlFor="wh-a">Address</label><input id="wh-a" name="address" /></div>
                <div><button className="p-btn p-btn--line" type="submit">Add warehouse</button></div>
              </ActionForm>
            )}
          </section>
          <section className="p-card" aria-labelledby="mv-h">
            <h2 id="mv-h">Recent changes</h2>
            {moves.length === 0 ? <p>—</p> : (
              <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: ".6rem", fontSize: ".86rem" }}>
                {moves.map(({ m, sku, warehouse }) => (
                  <li key={m.id}><b className="mono" style={{ color: m.delta > 0 ? "var(--good)" : "var(--bad)" }}>{m.delta > 0 ? "+" : ""}{m.delta}</b> <span className="mono">{sku}</span> @ {warehouse} → {m.balanceAfter}<br />
                    <span style={{ color: "var(--muted)" }}>{REASON[m.reason]}{m.note ? `: ${m.note}` : ""} · {fmtDateTime(m.createdAt)}</span></li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}
