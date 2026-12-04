/**
 * The user a service call acts for. Services check permissions themselves (defence in depth),
 * so a missing check in a page or action can't expose another tenant's data.
 */
import { AccessDenied, canAccessOrg, hasPermission, type Grant, type Permission } from "./rbac";

export type Actor = { userId: string; grants: Grant[] };

export function need(actor: Actor, perm: Permission) {
  if (!hasPermission(actor.grants, perm)) throw new AccessDenied();
}

export function needOrg(actor: Actor, organizationId: string, perm: Permission) {
  if (!canAccessOrg(actor.grants, organizationId, perm)) throw new AccessDenied();
}

/** Organisation IDs this actor belongs to with the given permission. */
export const orgsWith = (actor: Actor, perm: Permission) =>
  [...new Set(actor.grants.filter((g) => g.organizationId && canAccessOrg([g], g.organizationId, perm)).map((g) => g.organizationId!))];

/** A rule the user broke; the message is safe to show. */
export class BusinessError extends Error {
  constructor(message: string, readonly code = "invalid", readonly field?: string) { super(message); this.name = "BusinessError"; }
}
