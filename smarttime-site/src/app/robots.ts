import type { MetadataRoute } from "next";
import { site } from "@/config/site";

/** NEXT_PUBLIC_NOINDEX=1 (used for the Vercel preview) keeps the whole site out of search engines. */
export default function robots(): MetadataRoute.Robots {
  if (process.env.NEXT_PUBLIC_NOINDEX === "1") return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/", disallow: ["/seller", "/checkout", "/signin"] }, sitemap: `${site.url}/sitemap.xml` };
}
