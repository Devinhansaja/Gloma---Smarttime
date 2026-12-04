/**
 * Role-based access control. Pure functions: no database, no Next.js, so they are easy to test and review.
 *
 * A grant is a role plus an optional scope (one supplier organisation or one seller shop).
 * - Global roles (Smarttime staff, customer) have no scope.
 * - Supplier roles are scoped to an organisation; seller roles to a shop.
 * Permission checks answer "may this role do X at all"; resource checks (assertShopAccess / assertOrgAccess)
 * answer "on this particular shop / organisation". Both are needed for every private resource.
 */

export const ROLES = [
  "super_admin", "platform_admin", "finance_officer", "support_officer",
  "supplier_owner", "supplier_staff", "warehouse_operator",
  "seller", "customer", "courier_operator",
] as const;
export type Role = (typeof ROLES)[number];

export const STAFF_ROLES: readonly Role[] = ["super_admin", "platform_admin", "finance_officer", "support_officer"];
/** Roles that must use multi-factor authentication before reaching any staff page. */
export const MFA_REQUIRED_ROLES: readonly Role[] = ["super_admin", "platform_admin", "finance_officer"];
export const ORG_ROLES: readonly Role[] = ["supplier_owner", "supplier_staff", "warehouse_operator"];
export const SHOP_ROLES: readonly Role[] = ["seller"];

export const PERMISSIONS = [
  // platform administration
  "admin.access", "users.read", "users.manage", "roles.manage", "settings.manage", "audit.read", "couriers.manage",
  "suppliers.review", "sellers.review", "products.review", "categories.manage", "pricing.manage",
  // finance
  "finance.read", "finance.reconcile", "payouts.approve", "payouts.execute", "commissions.manage",
  // support
  "orders.read_all", "orders.support", "returns.manage",
  // supplier (scoped to their organisation)
  "supplier.access", "supplier.profile.manage", "supplier.staff.manage", "supplier.products.manage",
  "supplier.inventory.manage", "supplier.orders.fulfil", "supplier.finance.read",
  // reseller (scoped to their shop)
  "seller.access", "seller.shop.manage", "seller.products.manage", "seller.orders.manage", "seller.finance.read", "seller.payouts.request",
  // customer
  "customer.orders.read",
  // courier (scoped to assigned shipments)
  "courier.shipments.update",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const all = PERMISSIONS.filter((p) => !p.startsWith("supplier.") && !p.startsWith("seller.") && !p.startsWith("customer.") && !p.startsWith("courier.")) as Permission[];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  super_admin: all,
  platform_admin: all.filter((p) => !["roles.manage", "payouts.execute", "payouts.approve"].includes(p)),
  finance_officer: ["admin.access", "finance.read", "finance.reconcile", "payouts.approve", "payouts.execute", "commissions.manage", "orders.read_all", "audit.read"],
  support_officer: ["admin.access", "users.read", "orders.read_all", "orders.support", "returns.manage"],
  supplier_owner: ["supplier.access", "supplier.profile.manage", "supplier.staff.manage", "supplier.products.manage", "supplier.inventory.manage", "supplier.orders.fulfil", "supplier.finance.read"],
  supplier_staff: ["supplier.access", "supplier.products.manage", "supplier.inventory.manage", "supplier.orders.fulfil"],
  warehouse_operator: ["supplier.access", "supplier.inventory.manage", "supplier.orders.fulfil"],
  seller: ["seller.access", "seller.shop.manage", "seller.products.manage", "seller.orders.manage", "seller.finance.read", "seller.payouts.request"],
  customer: ["customer.orders.read"],
  courier_operator: ["courier.shipments.update"],
};

export type Grant = { role: Role; organizationId: string | null; shopId: string | null };

export const isRole = (v: string): v is Role => (ROLES as readonly string[]).includes(v);

export function hasPermission(grants: readonly Grant[], perm: Permission): boolean {
  return grants.some((g) => ROLE_PERMISSIONS[g.role]?.includes(perm));
}

/** Staff who may act across every shop / organisation for this permission (e.g. support reading all orders). */
const platformWide = (grants: readonly Grant[], perm: Permission) =>
  grants.some((g) => STAFF_ROLES.includes(g.role) && ROLE_PERMISSIONS[g.role].includes(perm));

/** May act on this shop: a seller grant scoped to it carrying the permission. Staff are not implicitly allowed. */
export function canAccessShop(grants: readonly Grant[], shopId: string, perm: Permission): boolean {
  return grants.some((g) => g.shopId === shopId && ROLE_PERMISSIONS[g.role].includes(perm));
}

export function canAccessOrg(grants: readonly Grant[], organizationId: string, perm: Permission): boolean {
  return grants.some((g) => g.organizationId === organizationId && ROLE_PERMISSIONS[g.role].includes(perm));
}

/** For admin screens that look at a tenant's data: tenant member with the permission, or staff with the platform permission. */
export function canAccessShopOrStaff(grants: readonly Grant[], shopId: string, perm: Permission, staffPerm: Permission) {
  return canAccessShop(grants, shopId, perm) || platformWide(grants, staffPerm);
}

export const requiresMfa = (grants: readonly Grant[]) => grants.some((g) => MFA_REQUIRED_ROLES.includes(g.role));
export const isStaff = (grants: readonly Grant[]) => grants.some((g) => STAFF_ROLES.includes(g.role));

/** Where a user lands after signing in. */
export function homeFor(grants: readonly Grant[]): string {
  if (isStaff(grants)) return "/admin";
  if (grants.some((g) => ORG_ROLES.includes(g.role))) return "/supplier";
  if (grants.some((g) => g.role === "seller")) return "/seller";
  return "/shop";
}

export class AccessDenied extends Error {
  readonly status = 403;
  constructor(message = "You do not have access to this.") { super(message); this.name = "AccessDenied"; }
}

export function assertShopAccess(grants: readonly Grant[], shopId: string, perm: Permission) {
  if (!canAccessShop(grants, shopId, perm)) throw new AccessDenied();
}

export function assertOrgAccess(grants: readonly Grant[], organizationId: string, perm: Permission) {
  if (!canAccessOrg(grants, organizationId, perm)) throw new AccessDenied();
}

/** Smarttime staff who hold this permission across every shop and organisation. */
export const staffCan = (grants: readonly Grant[], perm: Permission) => platformWide(grants, perm);
