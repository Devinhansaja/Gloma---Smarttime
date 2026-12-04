import Link from "next/link";
import Logo from "@/components/ui/Logo";
import { Icon } from "@/components/ui/Icons";
import { signOutAction } from "@/server/auth/actions";
import PortalNav, { type NavItem } from "./PortalNav";

/** Simple shell for the admin and supplier portals (server component). */
export default function PortalShell({ area, user, roles, nav, children }: {
  area: string; user: { name: string; email: string }; roles: string[];
  nav: NavItem[]; children: React.ReactNode;
}) {
  return (
    <div className="d-shell">
      <aside className="d-side" aria-label={area}>
        <Link href="/" aria-label="Smarttime.lk home"><Logo tone="light" /></Link>
        <div className="d-side__shop"><b>{area}</b><span>{roles.join(" · ")}</span></div>
        <PortalNav area={area} nav={nav} variant="side" />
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
        <PortalNav area={area} nav={nav} variant="tabs" />
        <main id="main" className="d-main">{children}</main>
      </div>
    </div>
  );
}
