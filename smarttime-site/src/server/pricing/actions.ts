"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "../db/client";
import { requestCtx } from "../auth/session";
import { attempt, currentActor } from "../auth/guard";
import type { FormState } from "../auth/actions";
import { BusinessError } from "../auth/actor";
import { parseLkr } from "../lib/money";
import * as svc from "./service";
import { parsePercent } from "./engine";

const money = (raw: FormDataEntryValue | null, field: string, label: string, allowZero = false) => {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  if (allowZero && /^0+(\.0{1,2})?$/.test(s)) return 0;
  const c = parseLkr(s);
  if (c === null) throw new BusinessError(`${label}: enter an amount in rupees, e.g. 200 or 199.50.`, "invalid", field);
  return c;
};

export async function setRuleAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    const actor = await currentActor("pricing.manage");
    const scope = String(fd.get("scope"));
    const feeType = String(fd.get("feeType"));
    if (!["global", "category", "supplier"].includes(scope) || !["fixed", "percent"].includes(feeType)) return { error: "Choose what the rule applies to and its type." };
    const amount = String(fd.get("amount") ?? "").trim();
    if (!amount) throw new BusinessError("Enter the margin.", "invalid", "amount");
    let fixedCents: number | null = null, percentBp: number | null = null;
    if (feeType === "fixed") {
      fixedCents = money(amount, "amount", "Margin", true);
    } else {
      percentBp = parsePercent(amount);
      if (percentBp === null) throw new BusinessError("Enter a percentage from 0 to 100, e.g. 10 or 12.5.", "invalid", "amount");
    }
    await svc.setRule(await getDb(), actor, {
      scope: scope as "global", feeType: feeType as "fixed",
      categoryId: String(fd.get("categoryId") ?? "") || null,
      organizationId: String(fd.get("organizationId") ?? "") || null,
      fixedCents, percentBp,
      minFeeCents: feeType === "percent" ? money(fd.get("minFee"), "minFee", "Lowest margin", true) : null,
      maxFeeCents: feeType === "percent" ? money(fd.get("maxFee"), "maxFee", "Highest margin", true) : null,
      note: String(fd.get("note") ?? "").slice(0, 300),
    }, await requestCtx());
    revalidatePath("/admin/pricing");
  });
}

export async function endRuleAction(_: FormState, fd: FormData): Promise<FormState> {
  return attempt(async () => {
    await svc.endRule(await getDb(), await currentActor("pricing.manage"), String(fd.get("ruleId")), await requestCtx());
    revalidatePath("/admin/pricing");
  });
}
