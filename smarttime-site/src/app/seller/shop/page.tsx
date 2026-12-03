import type { Metadata } from "next";
import ShopLink from "@/components/seller/ShopLink";

export const metadata: Metadata = { title: "My shop" };

export default function ShopPage() {
  return <ShopLink />;
}
