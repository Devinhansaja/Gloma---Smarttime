"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Logo from "@/components/ui/Logo";
import { Icon } from "@/components/ui/Icons";
import { ORDERS, SELLER } from "@/store/data";

const NAV = [
  { href: "/seller", label: "Overview", icon: "dash" },
  { href: "/seller/orders", label: "Orders", icon: "truck", count: ORDERS.filter((o) => o.status === "pending").length },
  { href: "/seller/products", label: "Products", icon: "box" },
  { href: "/seller/payouts", label: "Payouts", icon: "wallet" },
  { href: "/seller/shop", label: "My shop", icon: "store" },
];

export default function SellerShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const isCur = (href: string) => (href === "/seller" ? path === href : path.startsWith(href));

  return (
    <div className="d-shell">
      <aside className="d-side" aria-label="Seller hub">
        <Link href="/" aria-label="Smarttime.lk home"><Logo tone="light" /></Link>
        <div className="d-side__shop">
          <b>{SELLER.shop}</b>
          <span>/s/{SELLER.handle}</span>
        </div>
        <nav className="d-nav" aria-label="Seller sections">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={isCur(n.href) ? "page" : undefined}>
              <Icon id={n.icon} size={19} /> {n.label}
              {n.count ? <span className="c" aria-label={`${n.count} pending`}>{n.count}</span> : null}
            </Link>
          ))}
        </nav>
        <div className="d-side__foot d-nav">
          <Link href="/shop"><Icon id="bag" size={19} /> Catalogue</Link>
          <Link href="/signin"><Icon id="logout" size={19} /> Sign out</Link>
        </div>
      </aside>

      <div style={{ minWidth: 0 }}>
        <div className="d-mob">
          <Link href="/" aria-label="Smarttime.lk home"><Logo tone="light" /></Link>
          <Link href="/shop" style={{ marginLeft: "auto", fontSize: ".85rem", fontWeight: 600 }}>Catalogue</Link>
        </div>
        <nav className="d-tabs" aria-label="Seller sections">
          {NAV.map((n) => <Link key={n.href} href={n.href} aria-current={isCur(n.href) ? "page" : undefined}>{n.label}</Link>)}
        </nav>
        <main id="main" className="d-main">
          <div className="d-banner" role="note">
            <span className="s-demo">Sample data</span>
            <span>This seller hub shows example orders, customers and payouts. It is not connected to a real account.</span>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
