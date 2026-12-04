import type { Metadata } from "next";
import Catalogue, { type CatalogueQuery } from "@/components/store/Catalogue";
import { catalogueData } from "@/server/marketplace/pages";

export const metadata: Metadata = {
  title: "Catalogue",
  description: "Browse imported, locally made and branded products on Smarttime.lk.",
  alternates: { canonical: "/shop" },
};

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function ShopPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const query: CatalogueQuery = { cat: one(sp.cat), origin: one(sp.origin), sort: one(sp.sort), q: one(sp.q) };
  const { items, categories } = await catalogueData();
  return <Catalogue key={JSON.stringify(query)} query={query} items={items} categories={categories} />;
}
