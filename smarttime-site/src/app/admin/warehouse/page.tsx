import Link from "next/link";
import { staffContext } from "@/server/auth/current";
import { smarttimeQueue, type QueueTab } from "@/server/orders/service";
import { GROUP_ACTION_LABEL, nextGroupAction, type GroupStatus } from "@/server/orders/machine";
import { groupAction } from "@/server/orders/actions";
import { ActionForm } from "@/components/admin/ActionForm";
import { Empty, PageHead, Tabs } from "@/components/admin/ui";
import { GroupPill } from "@/components/orders/Pills";

export const metadata = { title: "Smarttime warehouse" };
const TABS: { key: QueueTab; label: string }[] = [
  { key: "to_pick", label: "To pick" }, { key: "picking", label: "Picking" }, { key: "packed", label: "Packed" }, { key: "ready", label: "Ready for dispatch" }, { key: "dispatched", label: "Sent" },
];
const day = (d: Date) => d.toLocaleString("en-GB", { timeZone: "Asia/Colombo", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default async function SmarttimeWarehouse({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const sp = await searchParams;
  const tab = TABS.find((t) => t.key === sp.tab)?.key ?? "to_pick";
  const { actor, db } = await staffContext("/admin/warehouse");
  const { counts, groups } = await smarttimeQueue(db, actor, tab);
  const now = Date.now();

  return (
    <>
      <PageHead kicker="Smarttime warehouse" title="Parcels to pack" lead={<>Orders you approved to ship from Smarttime&apos;s own warehouse, with their stock reserved there. Pick, pack, book the courier and hand it over. Add stock in <Link href="/admin/catalogue">Catalogue</Link>.</>} />
      <Tabs current={tab} items={TABS.map((t) => ({ key: t.key, label: `${t.label} (${counts[t.key]})`, href: `/admin/warehouse?tab=${t.key}` }))} />
      {groups.length === 0 ? <Empty>{tab === "to_pick" ? "Nothing to pack. Orders you approve 'from Smarttime warehouse' appear here." : "Nothing here."}</Empty> : (
        <div className="o-queue">
          {groups.map(({ g, ref, orderStatus, holdReason, placedAt, city, district, items, shipment }) => {
            const next = nextGroupAction(g.status as GroupStatus);
            const late = g.dueBy && g.status !== "dispatched" && g.dueBy.getTime() < now;
            const held = orderStatus === "on_hold";
            return (
              <article key={g.id} className="o-parcel" aria-labelledby={`g-${g.id}`}>
                <div className="o-parcel__head">
                  <div>
                    <h2 id={`g-${g.id}`} style={{ fontSize: "1rem" }}><Link className="o-ref" href={`/admin/warehouse/${g.id}`}>{ref}</Link>{g.number > 1 || tab === "dispatched" ? ` · parcel ${g.number}` : ""}</h2>
                    <span className="o-sub">Ordered {day(placedAt)} · to {city}, {district}</span>
                  </div>
                  {tab === "dispatched" ? <span><GroupPill status={g.status} /></span>
                    : <span className={late ? "o-late" : "o-sub"}>{g.dueBy ? `${late ? "Overdue: was due" : "Dispatch by"} ${day(g.dueBy)}` : "No dispatch target set"}</span>}
                </div>
                {held && <div className="o-warn">On hold: {holdReason}. Don&apos;t send it until it is resumed.</div>}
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
                  {next === "dispatch" && !shipment && !held && <Link className="p-btn p-btn--sm" href={`/admin/warehouse/${g.id}`}>Book courier</Link>}
                  {next && !held && !(next === "dispatch" && !shipment) && (
                    <ActionForm action={groupAction} className="">
                      <input type="hidden" name="groupId" value={g.id} /><input type="hidden" name="step" value={next} />
                      <button className="p-btn p-btn--sm" type="submit">{GROUP_ACTION_LABEL[next]}</button>
                    </ActionForm>
                  )}
                  <Link className="p-btn p-btn--line p-btn--sm" href={`/admin/warehouse/${g.id}/slip`} target="_blank">Packing slip</Link>
                  {shipment && <Link className="p-btn p-btn--line p-btn--sm" href={`/admin/warehouse/${g.id}/waybill`} target="_blank">Waybill</Link>}
                  <Link className="p-btn p-btn--line p-btn--sm" href={`/admin/warehouse/${g.id}`}>Details</Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
