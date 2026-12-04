"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "../db/client";
import { requestCtx } from "../auth/session";
import { attempt, currentActor } from "../auth/guard";
import type { FormState } from "../auth/actions";
import * as svc from "./service";

export async function userStatusAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const status = String(fd.get("status"));
    if (!["active", "suspended", "disabled"].includes(status)) return { error: "Unknown status." };
    await svc.changeUserStatus(await getDb(), await currentActor("users.manage"), String(fd.get("userId")), status as "active", String(fd.get("reason") ?? ""), await requestCtx());
    revalidatePath("/admin/users");
  });
}

export async function resetMfaAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    await svc.resetUserMfa(await getDb(), await currentActor("users.manage"), String(fd.get("userId")), await requestCtx());
    revalidatePath("/admin/users");
  });
}

export async function reviewShopAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const decision = String(fd.get("decision"));
    if (!["approve", "suspend", "reinstate"].includes(decision)) return { error: "Unknown decision." };
    await svc.reviewShop(await getDb(), await currentActor("sellers.review"), String(fd.get("shopId")), decision as "approve", String(fd.get("reason") ?? ""), await requestCtx());
    revalidatePath("/admin/sellers");
  });
}
