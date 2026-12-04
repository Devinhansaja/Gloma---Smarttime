import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SellerStorefront from "@/components/store/SellerStorefront";
import { storefrontData } from "@/server/marketplace/pages";
import { site } from "@/config/site";

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const data = await storefrontData((await params).handle);
  if (!data) return { title: "Shop not found", robots: { index: false } };
  const { shop, items } = data;
  const description = shop.description?.slice(0, 160) || `Shop ${shop.name} on Smarttime.lk. Cash on delivery, island-wide.`;
  const image = shop.coverKey ? `/media/shops/${shop.id}/cover` : items[0]?.item.img ? `${items[0].item.img}.webp` : undefined;
  return {
    title: shop.name, description,
    alternates: { canonical: `/s/${shop.handle}` },
    openGraph: { title: shop.name, description, url: `${site.url}/s/${shop.handle}`, images: image ? [{ url: image }] : undefined },
  };
}

export default async function StorefrontPage({ params }: { params: Promise<{ handle: string }> }) {
  const data = await storefrontData((await params).handle);
  if (!data) notFound();
  return <SellerStorefront shop={data.shop} items={data.items} />;
}
