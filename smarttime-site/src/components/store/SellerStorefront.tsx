import ProductCard from "./ProductCard";
import { Icon } from "@/components/ui/Icons";
import type { StoreItem } from "@/store/item";
import type { PublicShop } from "@/server/marketplace/service";

/** wa.me wants the number in international form without "+" or a leading 0. */
const waNumber = (n: string) => (n.startsWith("+") ? n.slice(1) : `94${n.slice(1)}`);

/** A seller's public shop: their story, contacts and policies, and the products they picked at their prices. */
export default function SellerStorefront({ shop, items }: { shop: PublicShop; items: { featured: boolean; item: StoreItem }[] }) {
  const featured = items.filter((i) => i.featured).map((i) => i.item);
  const rest = items.filter((i) => !i.featured).map((i) => i.item);
  const cats = new Set(items.map((i) => i.item.categoryLabel));
  const v = `?v=${shop.updatedAt.getTime()}`;
  const contacts = [
    shop.whatsapp && { href: `https://wa.me/${waNumber(shop.whatsapp)}`, label: "WhatsApp", icon: "phone" },
    shop.contactPhone && { href: `tel:${shop.contactPhone}`, label: shop.contactPhone, icon: "phone" },
    shop.contactEmail && { href: `mailto:${shop.contactEmail}`, label: "Email", icon: "link" },
    shop.facebookUrl && { href: shop.facebookUrl, label: "Facebook", icon: "facebook" },
    shop.instagramUrl && { href: shop.instagramUrl, label: "Instagram", icon: "camera" },
    shop.tiktokUrl && { href: shop.tiktokUrl, label: "TikTok", icon: "share" },
  ].filter(Boolean) as { href: string; label: string; icon: string }[];

  return (
    <div style={{ ["--brand" as string]: shop.brandColor ?? "var(--ink)" }}>
      {shop.coverKey && <div className="sf-cover"><img src={`/media/shops/${shop.id}/cover${v}`} alt="" width={2400} height={800} fetchPriority="high" /></div>}
      <section className="s-mast sf-mast">
        <div className="s-wrap s-mast__row">
          <div className="sf-id">
            {shop.logoKey && <img className="sf-logo" src={`/media/shops/${shop.id}/logo${v}`} alt={`${shop.name} logo`} width={96} height={96} />}
            <div>
              <p className="s-label">A shop on Smarttime</p>
              <h1>{shop.name}</h1>
              <p>{shop.description || "Hand-picked from the Smarttime catalogue. Cash on delivery, island-wide."}</p>
              {contacts.length > 0 && (
                <ul className="sf-contacts">
                  {contacts.map((c) => (
                    <li key={c.label}><a href={c.href} target={c.href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer nofollow"><Icon id={c.icon} size={14} /> {c.label}</a></li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <dl className="s-mast__stats">
            <div><dt className="s-label">Products</dt><dd><b>{String(items.length).padStart(2, "0")}</b></dd></div>
            <div><dt className="s-label">Since</dt><dd><b>{shop.createdAt.getFullYear()}</b></dd></div>
            <div><dt className="s-label">Payment</dt><dd><b>COD</b></dd></div>
          </dl>
        </div>
      </section>
      <div className="s-wrap" style={{ paddingBlock: "2rem 5rem" }}>
        {items.length === 0 ? (
          <div className="s-empty"><h2>No products yet</h2><p>{shop.name} is still stocking up. Please check back soon.</p></div>
        ) : (
          <>
            {featured.length > 0 && (
              <section aria-labelledby="sf-feat" style={{ marginBottom: "2.4rem" }}>
                <h2 id="sf-feat" className="s-label" style={{ marginBottom: "1rem" }}>Featured</h2>
                <div className="s-grid s-grid--4">{featured.map((p, i) => <ProductCard key={p.id} p={p} priority={i < 4} />)}</div>
              </section>
            )}
            {rest.length > 0 && (
              <section aria-labelledby="sf-all">
                <h2 id="sf-all" className="s-label" style={{ marginBottom: "1rem" }}>{featured.length ? "Everything else" : `All products · ${cats.size} categor${cats.size === 1 ? "y" : "ies"}`}</h2>
                <div className="s-grid s-grid--4">{rest.map((p, i) => <ProductCard key={p.id} p={p} priority={!featured.length && i < 4} />)}</div>
              </section>
            )}
          </>
        )}
        {(shop.deliveryPolicy || shop.returnPolicy) && (
          <section className="sf-policies" aria-label="Shop policies">
            {shop.deliveryPolicy && <div><h2 className="s-label">Delivery</h2><p>{shop.deliveryPolicy}</p></div>}
            {shop.returnPolicy && <div><h2 className="s-label">Returns</h2><p>{shop.returnPolicy}</p></div>}
          </section>
        )}
      </div>
    </div>
  );
}
