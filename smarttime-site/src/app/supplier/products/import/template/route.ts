import { IMPORT_TEMPLATE } from "@/server/catalog/import";
import { getAuth } from "@/server/auth/session";
import { hasPermission } from "@/server/auth/rbac";

export async function GET() {
  const auth = await getAuth();
  if (!auth || !hasPermission(auth.grants, "supplier.access")) return new Response("Sign in required", { status: 401 });
  return new Response("﻿" + IMPORT_TEMPLATE, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="smarttime-products-template.csv"' },
  });
}
