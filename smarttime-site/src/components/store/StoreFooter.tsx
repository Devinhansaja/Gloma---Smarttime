import Link from "next/link";
import Logo from "@/components/ui/Logo";
import { CATEGORIES } from "@/store/data";

export default function StoreFooter() {
  return (
    <footer className="s-foot">
      <div className="s-wrap">
        <div className="s-foot__row">
          <div>
            <Logo tone="light" />
            <p style={{ marginTop: "1rem", maxWidth: "36ch" }}>Imported, locally made and branded goods, and a shop of your own to sell them from.</p>
          </div>
          <div>
            <h3>Shop</h3>
            <ul>
              <li><Link href="/shop">Catalogue</Link></li>
              <li><Link href="/shop?sort=deals">Deals</Link></li>
              <li><Link href="/shop?origin=local">Locally made</Link></li>
              <li><Link href="/checkout">Checkout</Link></li>
              <li><Link href="/track">Track an order</Link></li>
            </ul>
          </div>
          <div>
            <h3>Categories</h3>
            <ul>
              {CATEGORIES.slice(0, 5).map((c) => <li key={c.id}><Link href={`/shop?cat=${c.id}`}>{c.label}</Link></li>)}
            </ul>
          </div>
          <div>
            <h3>Sell</h3>
            <ul>
              <li><Link href="/create-shop">Create your own shop</Link></li>
              <li><Link href="/signin">Sign in</Link></li>
              <li><Link href="/seller">Reseller hub</Link></li>
              <li><Link href="/">About Smarttime</Link></li>
            </ul>
          </div>
        </div>
        <div className="s-foot__base">
          <span>© {new Date().getFullYear()} Smarttime.lk</span>
          <span>Redesign preview: products, prices and orders are sample data.</span>
        </div>
      </div>
    </footer>
  );
}
