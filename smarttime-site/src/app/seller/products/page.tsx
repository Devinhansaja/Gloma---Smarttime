import type { Metadata } from "next";
import ProductsManager from "@/components/seller/ProductsManager";

export const metadata: Metadata = { title: "Products" };

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  return <ProductsManager tab={tab === "catalogue" ? "catalogue" : "mine"} />;
}
