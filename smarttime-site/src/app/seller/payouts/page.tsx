import type { Metadata } from "next";
import Payouts from "@/components/seller/Payouts";

export const metadata: Metadata = { title: "Payouts" };

export default function PayoutsPage() {
  return <Payouts />;
}
