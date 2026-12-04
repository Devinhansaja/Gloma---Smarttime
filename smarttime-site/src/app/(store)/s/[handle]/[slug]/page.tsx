import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ProductView from "@/components/store/ProductView";
import { storefrontItem } from "@/server/marketplace/pages";
import { site } from "@/config/site";

type P = { params: Promise<{ handle: string; slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { handle, slug } = await params;
  const data = await storefrontItem(handle, slug);
  if (!data) return { title: "Product not found", robots: { index: false } };
  const p = data.item;
  return {
    title: `${p.name} · ${data.shop.name}`, description: p.blurb,
    alternates: { canonical: `/s/${handle}/${p.slug}` },
    openGraph: { title: p.name, description: p.blurb, url: `${site.url}/s/${handle}/${p.slug}`, images: p.img ? [{ url: `${p.img}.webp` }] : undefined },
  };
}

export default async function ShopProductPage({ params }: P) {
  const { handle, slug } = await params;
  const data = await storefrontItem(handle, slug);
  if (!data) notFound();
  return <ProductView p={data.item} related={data.related} back={{ href: `/s/${handle}`, label: data.shop.name }} />;
}
