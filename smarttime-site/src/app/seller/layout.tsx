import type { Metadata } from "next";
import "@/styles/store.css";
import { StoreProvider } from "@/store/state";
import SellerShell from "@/components/seller/SellerShell";

export const metadata: Metadata = { title: { default: "Seller hub", template: "%s · Seller hub | Smarttime.lk" }, robots: { index: false } };

export default function SellerLayout({ children }: { children: React.ReactNode }) {
  return (
    <StoreProvider>
      <SellerShell>{children}</SellerShell>
    </StoreProvider>
  );
}
