import "@/styles/store.css";
import { StoreProvider } from "@/store/state";
import StoreHeader from "@/components/store/StoreHeader";
import StoreFooter from "@/components/store/StoreFooter";
import CartDrawer from "@/components/store/CartDrawer";
import { viewerSeesSmart } from "@/server/marketplace/viewer";

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  return (
    <StoreProvider canSeeSmart={await viewerSeesSmart()}>
      <div className="s-body">
        <StoreHeader />
        <main id="main">{children}</main>
        <StoreFooter />
      </div>
      <CartDrawer />
    </StoreProvider>
  );
}
