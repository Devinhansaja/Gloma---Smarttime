import type { Metadata } from "next";
import "@/styles/store.css";
import PortalShell from "@/components/admin/PortalShell";
import { requirePermission } from "@/server/auth/session";
import { STAFF_ROLES, staffCan } from "@/server/auth/rbac";
import { getDb } from "@/server/db/client";
import { unreadAlertCount } from "@/server/admin/alerts";
import { orders } from "@/server/db/schema";
import { inArray, sql } from "drizzle-orm";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin | Smarttime.lk" }, robots: { index: false, follow: false } };

const NAV = (alerts: number, toApprove: number, orderStaff: boolean) => [
  { href: "/admin", label: "Overview", icon: "dash" },
  ...(orderStaff ? [{ href: "/admin/alerts", label: "Alerts", icon: "badge", count: alerts }] : []),
  { href: "/admin/suppliers", label: "Suppliers", icon: "truck" },
  { href: "/admin/products", label: "Products", icon: "box" },
  { href: "/admin/catalogue", label: "Catalogue", icon: "grid" },
  { href: "/admin/categories", label: "Categories", icon: "tag" },
  { href: "/admin/sellers", label: "Resellers", icon: "store" },
  { href: "/admin/users", label: "Users", icon: "user" },
  { href: "/admin/audit-logs", label: "Audit log", icon: "shield" },
  { href: "/admin/orders", label: "Orders", icon: "receipt", count: toApprove },
  ...(orderStaff ? [{ href: "/admin/warehouse", label: "Warehouse", icon: "home" }] : []),
  { href: "/admin/shipments", label: "Shipments", icon: "plane" },
  { href: "/admin/couriers", label: "Couriers", icon: "phone" },
  { href: "/admin/payouts", label: "Payouts", icon: "wallet", soon: true },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const auth = await requirePermission("admin.access", "/admin");
  const roles = auth.grants.filter((g) => STAFF_ROLES.includes(g.role)).map((g) => g.role.replace(/_/g, " "));
  const orderStaff = staffCan(auth.grants, "orders.read_all");
  const db = await getDb();
  const [alerts, [pending]] = orderStaff ? await Promise.all([
    unreadAlertCount(db),
    db.select({ n: sql<number>`count(*)::int` }).from(orders).where(inArray(orders.status, ["pending_confirmation", "out_of_stock"])),
  ]) : [0, [{ n: 0 }]];
  return <PortalShell area="Smarttime admin" user={{ name: auth.user.fullName, email: auth.user.email }} roles={roles} nav={NAV(alerts, pending.n, orderStaff)}>{children}</PortalShell>;
}
