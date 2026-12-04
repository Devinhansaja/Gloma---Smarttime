import type { Metadata } from "next";
import Checkout from "@/components/store/Checkout";
import { getDb } from "@/server/db/client";
import { deliverySettings } from "@/server/orders/service";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function CheckoutPage() {
  const s = await deliverySettings(await getDb());
  const open = s.costCents !== null && s.chargeCents !== null;
  return <Checkout deliveryCharge={open ? s.chargeCents! / 100 : null} />;
}
