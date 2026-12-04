import type { Metadata } from "next";
import "@/styles/store.css";
import PortalShell from "@/components/admin/PortalShell";
import { requirePermission } from "@/server/auth/session";
import { ORG_ROLES } from "@/server/auth/rbac";

export const metadata: Metadata = { title: { default: "Supplier portal", template: "%s · Supplier portal | Smarttime.lk" }, robots: { index: false, follow: false } };

const NAV = [
  { href: "/supplier", label: "Overview", icon: "dash" },
  { href: "/supplier/verification", label: "Verification", icon: "shield" },
  { href: "/supplier/products", label: "Products", icon: "box" },
  { href: "/supplier/inventory", label: "Inventory", icon: "grid" },
  { href: "/supplier/orders", label: "Orders to pack", icon: "truck", soon: true },
  { href: "/supplier/payments", label: "Payments", icon: "wallet", soon: true },
];

export default async function SupplierLayout({ children }: { children: React.ReactNode }) {
  const auth = await requirePermission("supplier.access", "/supplier");
  const roles = auth.grants.filter((g) => ORG_ROLES.includes(g.role)).map((g) => g.role.replace(/_/g, " "));
  return <PortalShell area="Supplier portal" user={{ name: auth.user.fullName, email: auth.user.email }} roles={roles} nav={NAV}>{children}</PortalShell>;
}
