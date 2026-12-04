"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/Icons";

export type NavItem = { href: string; label: string; icon: string; soon?: boolean; count?: number };

/** Side navigation (desktop) and tab strip (mobile) with the current section marked. */
export default function PortalNav({ area, nav, variant }: { area: string; nav: NavItem[]; variant: "side" | "tabs" }) {
  const path = usePathname();
  const root = nav[0]?.href;
  const cur = (href: string) => (href === root ? path === href : path === href || path.startsWith(href + "/"));
  if (variant === "tabs") {
    return (
      <nav className="d-tabs" aria-label={`${area} sections`}>
        {nav.filter((n) => !n.soon).map((n) => <Link key={n.href} href={n.href} aria-current={cur(n.href) ? "page" : undefined}>{n.label}{n.count ? ` (${n.count})` : ""}</Link>)}
      </nav>
    );
  }
  return (
    <nav className="d-nav" aria-label={`${area} sections`}>
      {nav.map((n) => n.soon
        ? <span key={n.href} className="d-nav__soon" aria-disabled="true"><Icon id={n.icon} size={19} /> {n.label}<span className="c">Soon</span></span>
        : <Link key={n.href} href={n.href} aria-current={cur(n.href) ? "page" : undefined}><Icon id={n.icon} size={19} /> {n.label}{n.count ? <span className="c" aria-label={`${n.count} new`}>{n.count}</span> : null}</Link>)}
    </nav>
  );
}
