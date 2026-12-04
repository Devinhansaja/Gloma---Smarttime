import "server-only";
import { unstable_rethrow } from "next/navigation";
import { AccessDenied, type Permission } from "./rbac";
import { BusinessError, type Actor } from "./actor";
import { UploadError } from "../lib/files";
import { requirePermission, requireUser, type Auth } from "./session";
import type { FormState } from "./actions";

export const actorOf = (auth: Auth): Actor => ({ userId: auth.user.id, grants: auth.grants });

/** For server actions: the signed-in actor (redirects to sign-in when there is none). */
export async function currentActor(perm?: Permission): Promise<Actor> {
  return actorOf(perm ? await requirePermission(perm) : await requireUser());
}

/**
 * Runs an action body and turns expected failures into form messages. Unexpected errors are logged
 * and shown as a generic message, so internal details never reach the browser.
 */
export async function attempt(fn: () => Promise<FormState | void>): Promise<FormState> {
  try {
    return (await fn()) ?? { done: true };
  } catch (e) {
    unstable_rethrow(e); // let redirect() and notFound() through
    if (e instanceof BusinessError) return e.field ? { error: e.message, fields: { [e.field]: e.message } } : { error: e.message, code: e.code };
    if (e instanceof UploadError) return { error: e.message };
    if (e instanceof AccessDenied) return { error: "You don't have access to do that." };
    console.error("[action]", e);
    return { error: "Something went wrong. Please try again." };
  }
}
