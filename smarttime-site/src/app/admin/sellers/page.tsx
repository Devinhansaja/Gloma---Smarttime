import { requirePermission } from "@/server/auth/session";
import { actorOf } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import { listShops } from "@/server/admin/service";
import { reviewShopAction } from "@/server/admin/actions";
import { ActionForm } from "@/components/admin/ActionForm";
import { Empty, fmtDate, PageHead, Status, Tabs } from "@/components/admin/ui";

export const metadata = { title: "Resellers" };
const FILTERS = [["", "All"], ["pending_approval", "Awaiting approval"], ["approved", "Approved"], ["suspended", "Suspended"]] as const;

export default async function Sellers({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status = "" } = await searchParams;
  const auth = await requirePermission("sellers.review", "/admin/sellers");
  const rows = await listShops(await getDb(), actorOf(auth), FILTERS.some(([k]) => k === status) ? status || undefined : undefined);
  return (
    <>
      <PageHead kicker="Admin" title="Reseller shops" lead="New shops wait for approval unless automatic approval is switched on (SELLER_AUTO_APPROVE)." />
      <Tabs current={status} items={FILTERS.map(([k, l]) => ({ key: k, label: l, href: k ? `/admin/sellers?status=${k}` : "/admin/sellers" }))} />
      {rows.length === 0 ? <Empty>No shops here.</Empty> : (
        <div className="p-scroll"><table className="p-table">
          <thead><tr><th>Shop</th><th>Owner</th><th>Status</th><th>Opened</th><th>Action</th></tr></thead>
          <tbody>{rows.map((s) => (
            <tr key={s.id}>
              <td><b>{s.name}</b><br /><span className="mono" style={{ color: "var(--muted)" }}>/s/{s.handle}</span></td>
              <td>{s.owner}<br /><span style={{ color: "var(--muted)" }}>{s.email}</span></td>
              <td><Status value={s.status} /></td>
              <td style={{ whiteSpace: "nowrap" }}>{fmtDate(s.createdAt)}</td>
              <td style={{ minWidth: "14rem" }}>
                {s.status === "pending_approval" && <ActionForm action={reviewShopAction} success="Approved."><input type="hidden" name="shopId" value={s.id} /><input type="hidden" name="decision" value="approve" /><button className="p-btn p-btn--sm" type="submit">Approve</button></ActionForm>}
                {s.status === "suspended" && <ActionForm action={reviewShopAction} success="Reinstated."><input type="hidden" name="shopId" value={s.id} /><input type="hidden" name="decision" value="reinstate" /><button className="p-btn p-btn--sm" type="submit">Reinstate</button></ActionForm>}
                {s.status !== "suspended" && s.status !== "closed" && (
                  <details style={{ marginTop: ".4rem" }}><summary style={{ cursor: "pointer", fontSize: ".82rem" }}>Suspend…</summary>
                    <ActionForm action={reviewShopAction} success="Suspended."><input type="hidden" name="shopId" value={s.id} /><input type="hidden" name="decision" value="suspend" />
                      <input name="reason" placeholder="Reason (reseller sees it)" aria-label="Reason" style={{ minHeight: 36, borderRadius: 10, border: "1.5px solid var(--rule-strong)", padding: "0 .6rem" }} />
                      <button className="p-btn p-btn--bad p-btn--sm" type="submit">Suspend</button></ActionForm>
                  </details>
                )}
              </td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </>
  );
}
