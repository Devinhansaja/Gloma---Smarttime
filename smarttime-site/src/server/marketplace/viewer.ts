import "server-only";
import { getAuth } from "../auth/session";
import { hasPermission } from "../auth/rbac";

/** Smart Prices are shown only to signed-in sellers (they are what sellers pay; shoppers never see them). */
export async function viewerSeesSmart() {
  const auth = await getAuth();
  return !!auth && !auth.mfaPending && hasPermission(auth.grants, "seller.access");
}
