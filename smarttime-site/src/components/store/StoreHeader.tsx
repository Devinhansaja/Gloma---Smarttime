"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import Logo from "@/components/ui/Logo";
import { Icon } from "@/components/ui/Icons";
import { useStore } from "@/store/state";

const NAV = [
  { href: "/shop", label: "Catalogue" },
  { href: "/shop?origin=local", label: "Locally made" },
  { href: "/seller", label: "Reseller hub" },
];

export default function StoreHeader() {
  const { count, setDrawer, seller, setSeller, ready, canSeeSmart } = useStore();
  const router = useRouter();
  const path = usePathname();
  const [q, setQ] = useState("");

  return (
    <header className="s-head">
      <div className="s-wrap s-head__row">
        <Link href="/" aria-label="Smarttime.lk home"><Logo /></Link>
        <nav className="s-head__nav" aria-label="Store">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={n.href === path ? "page" : undefined}>{n.label}</Link>
          ))}
        </nav>
        <form
          className="s-search"
          role="search"
          onSubmit={(e) => { e.preventDefault(); router.push(q.trim() ? `/shop?q=${encodeURIComponent(q.trim())}` : "/shop"); }}
        >
          <Icon id="search" size={18} />
          <label className="sr-only" htmlFor="s-q">Search products</label>
          <input id="s-q" type="search" placeholder="Search products" value={q} onChange={(e) => setQ(e.target.value)} />
        </form>
        {canSeeSmart && (
          <div className="s-mode" role="group" aria-label="View prices as">
            <button type="button" aria-pressed={!seller} onClick={() => setSeller(false)}>Shopper</button>
            <button type="button" aria-pressed={seller} onClick={() => setSeller(true)}>Reseller</button>
          </div>
        )}
        <Link className="s-head__signin" href="/signin">Sign in</Link>
        <button className="s-iconbtn" type="button" onClick={() => setDrawer(true)} aria-label={`Open cart, ${count} item${count === 1 ? "" : "s"}`}>
          <Icon id="bag" size={20} />
          {ready && count > 0 && <span className="s-badge" aria-hidden="true">{count}</span>}
        </button>
      </div>
    </header>
  );
}
