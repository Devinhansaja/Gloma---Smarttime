import type { Metadata } from "next";
import "@/styles/store.css";
import { StoreProvider } from "@/store/state";
import SellerShell from "@/components/seller/SellerShell";
import { requirePermission } from "@/server/auth/session";
import { sellerShops } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { orders } from "@/server/db/schema";
import { and, eq, inArray, sql } from "drizzle-orm";

export const metadata: Metadata = { title: { default: "Reseller hub", template: "%s · Reseller hub | Smarttime.lk" }, robots: { index: false } };

export default async function SellerLayout({ children }: { children: React.ReactNode }) {
  const auth = await requirePermission("seller.access", "/seller");
  const [shop] = await sellerShops(auth);
  const [{ n }] = shop
    ? await (await getDb()).select({ n: sql<number>`count(*)::int` }).from(orders).where(and(eq(orders.shopId, shop.id), inArray(orders.status, ["pending_confirmation", "out_of_stock"])))
    : [{ n: 0 }];
  return (
    <StoreProvider>
      <SellerShell account={{ name: auth.user.fullName, email: auth.user.email, shop: shop ? { name: shop.name, handle: shop.handle, status: shop.status } : null, toConfirm: n }}>
        {children}
      </SellerShell>
    </StoreProvider>
  );
}
