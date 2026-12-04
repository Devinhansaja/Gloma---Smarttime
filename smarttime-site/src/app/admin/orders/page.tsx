import Link from "next/link";
import { requirePermission } from "@/server/auth/session";
import { actorOf } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import { adminOrders, type OrderTab } from "@/server/orders/service";
import { CHANNEL_LABEL, type Channel } from "@/server/orders/machine";
import { formatLkr } from "@/server/lib/money";
import { Empty, fmtDateTime, PageHead, Tabs } from "@/components/admin/ui";
import { OrderPill } from "@/components/orders/Pills";

export const metadata = { title: "Orders" };
const TABS: { key: OrderTab; label: string }[] = [
  { key: "confirm", label: "To approve" }, { key: "active", label: "In progress" }, { key: "dispatched", label: "On the way" },
  { key: "problems", label: "Delivery problems" }, { key: "delivered", label: "Delivered" }, { key: "cancelled", label: "Cancelled" }, { key: "all", label: "All" },
];

export default async function AdminOrders({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; channel?: string }> }) {
  const sp = await searchParams;
  const tab = TABS.find((t) => t.key === sp.tab)?.key ?? "all";
  const channel = sp.channel === "marketplace" || sp.channel === "sellers" ? sp.channel : undefined;
  const auth = await requirePermission("orders.read_all", "/admin/orders");
  const { list, counts } = await adminOrders(await getDb(), actorOf(auth), { tab, q: sp.q, channel });
  const href = (t: OrderTab) => `/admin/orders?tab=${t}${channel ? `&channel=${channel}` : ""}${sp.q ? `&q=${encodeURIComponent(sp.q)}` : ""}`;
  return (
    <>
      <PageHead kicker="Admin" title="Orders" lead="Every order on the platform. Approve new orders here: choose for each parcel whether Smarttime&apos;s warehouse or the supplier sends it." />
      <Tabs current={tab} items={TABS.map((t) => ({ key: t.key, label: `${t.label} (${counts[t.key]})`, href: href(t.key) }))} />
      <form className="o-filters" role="search" action="/admin/orders">
        <input type="hidden" name="tab" value={tab} />
        <label className="sr-only" htmlFor="aq">Search</label>
        <input id="aq" name="q" type="search" defaultValue={sp.q ?? ""} placeholder="Order number, customer name or phone" />
        <label className="sr-only" htmlFor="ach">Sold by</label>
        <select id="ach" name="channel" defaultValue={channel ?? ""}><option value="">All sales</option><option value="marketplace">Smarttime catalogue</option><option value="sellers">Reseller shops</option></select>
        <button className="p-btn p-btn--line p-btn--sm" type="submit">Search</button>
      </form>
      {list.length === 0 ? <Empty>No orders here.</Empty> : (
        <div className="p-scroll"><table className="p-table">
          <thead><tr><th>Order</th><th>Sold by</th><th>Customer</th><th className="num">Total</th><th className="num">Smarttime margin</th><th>Status</th></tr></thead>
          <tbody>{list.map(({ o, f, shopName }) => (
            <tr key={o.id}>
              <td><Link className="o-ref" href={`/admin/orders/${o.id}`}>{o.reference}</Link><span className="o-sub">{fmtDateTime(o.placedAt)} · {CHANNEL_LABEL[o.channel as Channel]}</span></td>
              <td>{shopName ?? "Smarttime"}</td>
              <td>{o.customerName}<span className="o-sub">{o.district}</span></td>
              <td className="num mono">{formatLkr(o.totalCents)}</td>
              <td className="num mono">{formatLkr(f.platformMarginCents + f.retailMarginCents)}</td>
              <td><OrderPill status={o.status} /></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </>
  );
}
