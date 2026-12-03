import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SellerStorefront from "@/components/store/SellerStorefront";
import { SELLER } from "@/store/data";

export const dynamicParams = false;
export function generateStaticParams() {
  return [{ handle: SELLER.handle }];
}

export const metadata: Metadata = { title: SELLER.shop, description: `Shop ${SELLER.shop} on Smarttime.lk.` };

export default async function StorefrontPage({ params }: { params: Promise<{ handle: string }> }) {
  if ((await params).handle !== SELLER.handle) notFound();
  return <SellerStorefront />;
}
