import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ProductView from "@/components/store/ProductView";
import { catalogueItem } from "@/server/marketplace/pages";
import { site } from "@/config/site";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const data = await catalogueItem((await params).slug);
  if (!data) return {};
  const p = data.item;
  return {
    title: p.name,
    description: p.blurb,
    alternates: { canonical: `/shop/${p.slug}` },
    openGraph: { title: p.name, description: p.blurb, url: `${site.url}/shop/${p.slug}`, images: p.img ? [{ url: `${p.img}.webp` }] : undefined },
  };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const data = await catalogueItem((await params).slug);
  if (!data) notFound();
  return <ProductView p={data.item} related={data.related} back={{ href: "/shop", label: "Catalogue" }} />;
}
