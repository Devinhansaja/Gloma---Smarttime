import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/ui/Icons";
import { OrderPill } from "@/components/orders/Pills";
import { sellerContext } from "@/server/auth/current";
import { sellerOrders, type OrderTab } from "@/server/orders/service";
import { CHANNEL_LABEL, type Channel } from "@/server/orders/machine";
import { formatLkr } from "@/server/lib/money";

export const metadata: Metadata = { title: "Orders" };

const TABS: { key: OrderTab; label: string }[] = [
  { key: "confirm", label: "Awaiting approval" }, { key: "active", label: "In progress" }, { key: "dispatched", label: "On the way" },
  { key: "problems", label: "Delivery problems" }, { key: "delivered", label: "Delivered" }, { key: "cancelled", label: "Cancelled" }, { key: "all", label: "All" },
];
const when = (d: Date) => d.toLocaleString("en-GB", { timeZone: "Asia/Colombo", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string }> }) {
  const sp = await searchParams;
  const { actor, shop, db } = await sellerContext();
  if (!shop) return <div className="d-card"><div className="s-empty"><h2>No shop yet</h2><p>Your account has no shop. Contact Smarttime.</p></div></div>;
  const tab = TABS.find((t) => t.key === sp.tab)?.key ?? "all";
  const { list, counts } = await sellerOrders(db, actor, shop.id, { tab, q: sp.q });
  const qs = (t: OrderTab) => `/seller/orders?tab=${t}${sp.q ? `&q=${encodeURIComponent(sp.q)}` : ""}`;

  return (
    <>
      <div className="d-top">
        <div>
          <p className="s-label">{counts.all} order{counts.all === 1 ? "" : "s"}{counts.confirm ? ` · ${counts.confirm} awaiting approval` : ""}</p>
          <h1>Orders</h1>
          <p>Orders from your shop and the ones you add yourself. Smarttime checks and approves every order, then it is packed and sent to the courier.</p>
        </div>
        {shop.status === "approved" && <div className="d-actions"><Link className="s-btn s-btn--ink s-btn--sm" href="/seller/orders/new"><Icon id="plus" size={16} /> New order</Link></div>}
      </div>

      <nav className="d-seg" aria-label="Order lists" style={{ marginBottom: "1rem", flexWrap: "wrap" }}>
        {TABS.map((t) => (
          <Link key={t.key} href={qs(t.key)} aria-current={t.key === tab ? "page" : undefined}>{t.label} ({counts[t.key]})</Link>
        ))}
      </nav>

      <form className="o-filters" role="search" action="/seller/orders">
        <input type="hidden" name="tab" value={tab} />
        <label className="sr-only" htmlFor="oq">Search orders</label>
        <input id="oq" name="q" type="search" defaultValue={sp.q ?? ""} placeholder="Order number, customer name or phone" />
        <button className="s-btn s-btn--sm s-btn--line" type="submit">Search</button>
      </form>

      {list.length === 0 ? (
        <div className="d-card"><div className="s-empty">
          <h2>{counts.all === 0 ? "No orders yet" : "Nothing here"}</h2>
          <p>{counts.all === 0 ? "When a customer orders from your shop it appears here. You can also add an order you took on WhatsApp, Facebook or by phone." : "Try another list or search."}</p>
        </div></div>
      ) : (
        <div className="p-scroll">
          <table className="p-table">
            <thead><tr><th>Order</th><th>Customer</th><th>Products</th><th className="num">Total</th><th className="num">Est. earnings</th><th>Status</th></tr></thead>
            <tbody>
              {list.map(({ o, f, items }) => (
                <tr key={o.id}>
                  <td><Link className="o-ref" href={`/seller/orders/${o.id}`}>{o.reference}</Link><span className="o-sub">{when(o.placedAt)} · {CHANNEL_LABEL[o.channel as Channel]}</span></td>
                  <td>{o.customerName}<span className="o-sub">{o.city}, {o.district}</span></td>
                  <td>{items[0]?.qty} × {items[0]?.name}{items.length > 1 && <span className="o-sub">and {items.length - 1} more</span>}</td>
                  <td className="num mono">{formatLkr(o.totalCents)}</td>
                  <td className="num mono">{o.status === "cancelled" ? "—" : formatLkr(f.sellerEstimatedCents)}</td>
                  <td><OrderPill status={o.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="lp-foot">Est. earnings = your price − Company price − delivery cost, as worked out when the order was placed. Earnings are paid out once finance is connected.</p>
    </>
  );
}
