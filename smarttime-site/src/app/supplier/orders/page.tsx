import Link from "next/link";
import { supplierContext } from "@/server/auth/current";
import { supplierQueue, type QueueTab } from "@/server/orders/service";
import { GROUP_ACTION_LABEL, nextGroupAction, type GroupStatus } from "@/server/orders/machine";
import { groupAction } from "@/server/orders/actions";
import { ActionForm } from "@/components/admin/ActionForm";
import { Empty, PageHead, Tabs } from "@/components/admin/ui";
import { GroupPill } from "@/components/orders/Pills";
import { activeProviders } from "@/server/logistics/service";

export const metadata = { title: "Orders to pack" };
const TABS: { key: QueueTab; label: string }[] = [
  { key: "to_pick", label: "To pick" }, { key: "picking", label: "Picking" }, { key: "packed", label: "Packed" }, { key: "ready", label: "Ready for dispatch" }, { key: "dispatched", label: "Sent" },
];
const day = (d: Date) => d.toLocaleString("en-GB", { timeZone: "Asia/Colombo", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default async function SupplierOrders({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const sp = await searchParams;
  const tab = TABS.find((t) => t.key === sp.tab)?.key ?? "to_pick";
  const { actor, org, db } = await supplierContext();
  const { counts, groups } = await supplierQueue(db, actor, org.id, tab);
  const now = Date.now();
  const couriers = tab === "packed" || tab === "ready" ? await activeProviders(db) : [];

  return (
    <>
      <PageHead kicker="Supplier" title="Orders to pack" lead="Confirmed orders with their stock already reserved for you. Oldest and most urgent first. Customer details are for delivery only." />
      {couriers.length > 0 && groups.some((x) => x.shipment?.status === "booked") && (
        <p className="o-sub" style={{ marginBottom: ".8rem" }}>Pickup list for the courier (CSV, parcels booked but not handed over):{" "}
          {couriers.map((c, i) => <span key={c.id}>{i > 0 && " · "}<a href={`/supplier/orders/manifest?provider=${c.id}`}>{c.name}</a></span>)}
        </p>
      )}
      <Tabs current={tab} items={TABS.map((t) => ({ key: t.key, label: `${t.label} (${counts[t.key]})`, href: `/supplier/orders?tab=${t.key}` }))} />
      {groups.length === 0 ? <Empty>{tab === "to_pick" ? "No new orders. Confirmed orders appear here with their stock reserved." : "Nothing here."}</Empty> : (
        <div className="o-queue">
          {groups.map(({ g, ref, orderStatus, holdReason, placedAt, city, district, items, shipment }) => {
            const next = nextGroupAction(g.status as GroupStatus);
            const late = g.dueBy && g.status !== "dispatched" && g.dueBy.getTime() < now;
            const held = orderStatus === "on_hold";
            return (
              <article key={g.id} className="o-parcel" aria-labelledby={`g-${g.id}`}>
                <div className="o-parcel__head">
                  <div>
                    <h2 id={`g-${g.id}`} style={{ fontSize: "1rem" }}><Link className="o-ref" href={`/supplier/orders/${g.id}`}>{ref}</Link>{g.number > 1 || tab === "dispatched" ? ` · parcel ${g.number}` : ""}</h2>
                    <span className="o-sub">Ordered {day(placedAt)} · to {city}, {district}</span>
                  </div>
                  {tab === "dispatched" ? <span><GroupPill status={g.status} /></span>
                    : <span className={late ? "o-late" : "o-sub"}>{g.dueBy ? `${late ? "Overdue: was due" : "Dispatch by"} ${day(g.dueBy)}` : "No dispatch target set"}</span>}
                </div>
                {held && <div className="o-warn">On hold: {holdReason}. Don&apos;t send it until the reseller resumes it.</div>}
                {shipment && <p className="o-sub">{shipment.courier} · waybill <span className="mono">{shipment.tracking}</span>{shipment.status === "booked" ? " · booked, not handed over" : g.dispatchedAt ? ` · handed over ${day(g.dispatchedAt)}` : ""}</p>}
                <table>
                  <tbody>
                    {items.map((i) => (
                      <tr key={i.id}>
                        <td><b>{i.qty} ×</b> {i.name}{i.option && ` · ${i.option}`} <span className="mono o-sub" style={{ display: "inline" }}>{i.sku}</span></td>
                        <td className="mono">{i.from.map((f) => `${f.qty} from ${f.warehouse}`).join(", ") || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="o-acts">
                  {next === "dispatch" && !shipment && !held && <Link className="p-btn p-btn--sm" href={`/supplier/orders/${g.id}`}>Book courier</Link>}
                  {next && !held && !(next === "dispatch" && !shipment) && (
                    <ActionForm action={groupAction} className="">
                      <input type="hidden" name="groupId" value={g.id} /><input type="hidden" name="step" value={next} />
                      <button className="p-btn p-btn--sm" type="submit">{GROUP_ACTION_LABEL[next]}</button>
                    </ActionForm>
                  )}
                  <Link className="p-btn p-btn--line p-btn--sm" href={`/supplier/orders/${g.id}/slip`} target="_blank">Packing slip</Link>
                  {shipment && <Link className="p-btn p-btn--line p-btn--sm" href={`/supplier/orders/${g.id}/waybill`} target="_blank">Waybill</Link>}
                  <Link className="p-btn p-btn--line p-btn--sm" href={`/supplier/orders/${g.id}`}>Details</Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
