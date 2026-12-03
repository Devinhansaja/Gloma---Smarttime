import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ProductView from "@/components/store/ProductView";
import { PRODUCTS, bySlug } from "@/store/data";

export const dynamicParams = false;
export function generateStaticParams() {
  return PRODUCTS.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = bySlug((await params).slug);
  if (!p) return {};
  return {
    title: p.name,
    description: p.blurb,
    alternates: { canonical: `/shop/${p.slug}` },
    openGraph: { title: p.name, description: p.blurb, images: [{ url: `${p.img}.webp` }] },
  };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = bySlug((await params).slug);
  if (!p) notFound();
  return <ProductView p={p} />;
}
