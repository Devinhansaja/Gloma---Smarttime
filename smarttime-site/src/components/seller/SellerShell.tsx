"use client";

import Link from "next/link";
import { createContext, useContext } from "react";
import { usePathname } from "next/navigation";
import Logo from "@/components/ui/Logo";
import { Icon } from "@/components/ui/Icons";
import { signOutAction } from "@/server/auth/actions";

export type SellerAccount = { name: string; email: string; shop: { name: string; handle: string; status: string } | null; toConfirm: number };

const nav = (toConfirm: number) => [
  { href: "/seller", label: "Overview", icon: "dash" },
  { href: "/seller/orders", label: "Orders", icon: "truck", count: toConfirm },
  { href: "/seller/products", label: "Products", icon: "box" },
  { href: "/seller/payouts", label: "Payouts", icon: "wallet" },
  { href: "/seller/shop", label: "My shop", icon: "store" },
];

const AccountCtx = createContext<SellerAccount | null>(null);
/** The signed-in seller (name, email, shop) for components inside the seller hub. */
export const useSellerAccount = () => useContext(AccountCtx);

export default function SellerShell({ account, children }: { account: SellerAccount; children: React.ReactNode }) {
  const path = usePathname();
  const NAV = nav(account.toConfirm);
  const isCur = (href: string) => (href === "/seller" ? path === href : path.startsWith(href));

  return (
    <AccountCtx.Provider value={account}>
    <div className="d-shell">
      <aside className="d-side" aria-label="Reseller hub">
        <Link href="/" aria-label="Smarttime.lk home"><Logo tone="light" /></Link>
        <div className="d-side__shop">
          <b>{account.shop?.name ?? "No shop yet"}</b>
          {account.shop && <span>/s/{account.shop.handle}</span>}
        </div>
        <nav className="d-nav" aria-label="Reseller sections">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={isCur(n.href) ? "page" : undefined}>
              <Icon id={n.icon} size={19} /> {n.label}
              {n.count ? <span className="c" aria-label={`${n.count} awaiting approval`}>{n.count}</span> : null}
            </Link>
          ))}
        </nav>
        <div className="d-side__foot d-nav">
          <Link href="/shop"><Icon id="bag" size={19} /> Catalogue</Link>
          <div className="d-user"><b>{account.name}</b>{account.email}</div>
          <form action={signOutAction}>
            <button type="submit" className="d-signout"><Icon id="logout" size={19} /> Sign out</button>
          </form>
        </div>
      </aside>

      <div style={{ minWidth: 0 }}>
        <div className="d-mob">
          <Link href="/" aria-label="Smarttime.lk home"><Logo tone="light" /></Link>
          <Link href="/shop" style={{ marginLeft: "auto", fontSize: ".85rem", fontWeight: 600 }}>Catalogue</Link>
          <form action={signOutAction}><button type="submit" style={{ fontSize: ".85rem", fontWeight: 600, marginLeft: ".9rem" }}>Sign out</button></form>
        </div>
        <nav className="d-tabs" aria-label="Reseller sections">
          {NAV.map((n) => <Link key={n.href} href={n.href} aria-current={isCur(n.href) ? "page" : undefined}>{n.label}</Link>)}
        </nav>
        <main id="main" className="d-main">
          {account.shop?.status === "pending_approval" && (
            <div className="d-banner" role="status">
              <span className="s-demo">Awaiting approval</span>
              <span>Smarttime is reviewing your shop. You can look around; customers can&apos;t see your shop yet.</span>
            </div>
          )}
          {!/^\/seller\/(products|shop|orders)/.test(path) && (
            <div className="d-banner" role="note">
              <span className="s-demo">Sample data</span>
              <span>You are signed in to your real account. The figures and payouts on this page are still examples until finance is connected. Orders, products and your shop are real.</span>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
    </AccountCtx.Provider>
  );
}
