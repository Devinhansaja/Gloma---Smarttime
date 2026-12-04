import type { MetadataRoute } from "next";
import { eq } from "drizzle-orm";
import { site } from "@/config/site";
import { getDb } from "@/server/db/client";
import { shops } from "@/server/db/schema";
import { marketplaceCatalogue } from "@/server/marketplace/service";

// Built on request from the database (not at build time, when there may be no database).
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const db = await getDb();
  const [items, liveShops] = await Promise.all([
    marketplaceCatalogue(db),
    db.select({ handle: shops.handle, updatedAt: shops.updatedAt }).from(shops).where(eq(shops.status, "approved")),
  ]);
  return [
    { url: site.url, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${site.url}/shop`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${site.url}/create-shop`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    ...items.map((p) => ({ url: `${site.url}/shop/${p.slug}`, lastModified: p.approvedAt ?? now, changeFrequency: "weekly" as const, priority: 0.6 })),
    ...liveShops.map((s) => ({ url: `${site.url}/s/${s.handle}`, lastModified: s.updatedAt, changeFrequency: "weekly" as const, priority: 0.5 })),
  ];
}
