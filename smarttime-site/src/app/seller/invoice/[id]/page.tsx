import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Invoice from "@/components/seller/Invoice";
import { ORDERS } from "@/store/data";

export const dynamicParams = false;
export function generateStaticParams() {
  return ORDERS.map((o) => ({ id: o.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  return { title: `Invoice ${(await params).id}` };
}

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const order = ORDERS.find((o) => o.id === id);
  if (!order) notFound();
  return <Invoice order={order} />;
}
