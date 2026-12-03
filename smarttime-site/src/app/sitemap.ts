import type { MetadataRoute } from "next";
import { site } from "@/config/site";
import { PRODUCTS } from "@/store/data";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: site.url, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${site.url}/shop`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${site.url}/create-shop`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    ...PRODUCTS.map((p) => ({ url: `${site.url}/shop/${p.slug}`, lastModified: now, changeFrequency: "weekly" as const, priority: 0.6 })),
  ];
}
