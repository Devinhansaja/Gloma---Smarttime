import Link from "next/link";
import Logo from "@/components/ui/Logo";
import { Icon } from "@/components/ui/Icons";
import { signOutAction } from "@/server/auth/actions";

/** Simple shell for the admin and supplier portals (server component). */
export default function PortalShell({ area, user, roles, nav, children }: {
  area: string; user: { name: string; email: string }; roles: string[];
  nav: { href: string; label: string; icon: string; soon?: boolean }[]; children: React.ReactNode;
}) {
  return (
    <div className="d-shell">
      <aside className="d-side" aria-label={area}>
        <Link href="/" aria-label="Smarttime.lk home"><Logo tone="light" /></Link>
        <div className="d-side__shop"><b>{area}</b><span>{roles.join(" · ")}</span></div>
        <nav className="d-nav" aria-label={`${area} sections`}>
          {nav.map((n) => n.soon
            ? <span key={n.href} className="d-nav__soon" aria-disabled="true"><Icon id={n.icon} size={19} /> {n.label}<span className="c">Soon</span></span>
            : <Link key={n.href} href={n.href}><Icon id={n.icon} size={19} /> {n.label}</Link>)}
        </nav>
        <div className="d-side__foot d-nav">
          <div className="d-user"><b>{user.name}</b>{user.email}</div>
          <form action={signOutAction}><button type="submit" className="d-signout"><Icon id="logout" size={19} /> Sign out</button></form>
        </div>
      </aside>
      <div style={{ minWidth: 0 }}>
        <div className="d-mob">
          <Link href="/" aria-label="Smarttime.lk home"><Logo tone="light" /></Link>
          <form action={signOutAction} style={{ marginLeft: "auto" }}><button type="submit" style={{ fontSize: ".85rem", fontWeight: 600 }}>Sign out</button></form>
        </div>
        <main id="main" className="d-main">{children}</main>
      </div>
    </div>
  );
}
