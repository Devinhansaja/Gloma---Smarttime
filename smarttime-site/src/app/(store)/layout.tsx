import "@/styles/store.css";
import { StoreProvider } from "@/store/state";
import StoreHeader from "@/components/store/StoreHeader";
import StoreFooter from "@/components/store/StoreFooter";
import CartDrawer from "@/components/store/CartDrawer";

export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return (
    <StoreProvider>
      <div className="s-body">
        <StoreHeader />
        <main id="main">{children}</main>
        <StoreFooter />
      </div>
      <CartDrawer />
    </StoreProvider>
  );
}
