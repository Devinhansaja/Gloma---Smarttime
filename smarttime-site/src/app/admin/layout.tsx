import type { Metadata } from "next";
import "@/styles/store.css";
import PortalShell from "@/components/admin/PortalShell";
import { requirePermission } from "@/server/auth/session";
import { STAFF_ROLES } from "@/server/auth/rbac";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin | Smarttime.lk" }, robots: { index: false, follow: false } };

const NAV = [
  { href: "/admin", label: "Overview", icon: "dash" },
  { href: "/admin/suppliers", label: "Suppliers", icon: "truck" },
  { href: "/admin/products", label: "Products", icon: "box" },
  { href: "/admin/categories", label: "Categories", icon: "tag" },
  { href: "/admin/pricing", label: "Pricing", icon: "coins" },
  { href: "/admin/sellers", label: "Sellers", icon: "store" },
  { href: "/admin/users", label: "Users", icon: "user" },
  { href: "/admin/audit-logs", label: "Audit log", icon: "shield" },
  { href: "/admin/orders", label: "Orders", icon: "receipt" },
  { href: "/admin/shipments", label: "Shipments", icon: "plane" },
  { href: "/admin/couriers", label: "Couriers", icon: "phone" },
  { href: "/admin/payouts", label: "Payouts", icon: "wallet", soon: true },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const auth = await requirePermission("admin.access", "/admin");
  const roles = auth.grants.filter((g) => STAFF_ROLES.includes(g.role)).map((g) => g.role.replace(/_/g, " "));
  return <PortalShell area="Smarttime admin" user={{ name: auth.user.fullName, email: auth.user.email }} roles={roles} nav={NAV}>{children}</PortalShell>;
}
