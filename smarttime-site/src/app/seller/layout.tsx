import type { Metadata } from "next";
import "@/styles/store.css";
import { StoreProvider } from "@/store/state";
import SellerShell from "@/components/seller/SellerShell";
import { requirePermission } from "@/server/auth/session";
import { sellerShops } from "@/server/auth/current";

export const metadata: Metadata = { title: { default: "Seller hub", template: "%s · Seller hub | Smarttime.lk" }, robots: { index: false } };

export default async function SellerLayout({ children }: { children: React.ReactNode }) {
  const auth = await requirePermission("seller.access", "/seller");
  const [shop] = await sellerShops(auth);
  return (
    <StoreProvider>
      <SellerShell account={{ name: auth.user.fullName, email: auth.user.email, shop: shop ? { name: shop.name, handle: shop.handle, status: shop.status } : null }}>
        {children}
      </SellerShell>
    </StoreProvider>
  );
}
