import type { Metadata } from "next";
import { sellerContext } from "@/server/auth/current";
import { removeShopImageAction, saveShopSettingsAction, uploadShopImageAction } from "@/server/marketplace/actions";
import { site } from "@/config/site";
import ShopLink from "@/components/seller/ShopLink";
import { ActionForm, FieldError } from "@/components/admin/ActionForm";

export const metadata: Metadata = { title: "My shop" };

const opt = <span style={{ fontWeight: 400, color: "var(--muted)" }}>(optional)</span>;

export default async function ShopPage() {
  const { shop } = await sellerContext();
  if (!shop) return <div className="d-card"><div className="s-empty"><h2>No shop yet</h2><p>Your account has no shop. Contact Smarttime.</p></div></div>;
  const locked = shop.status === "suspended" || shop.status === "closed";
  const v = `?v=${shop.updatedAt.getTime()}`;
  const hidden = <><input type="hidden" name="shopId" value={shop.id} /><input type="hidden" name="handle" value={shop.handle} /></>;
  return (
    <>
      <div className="d-top">
        <div>
          <p className="s-label">/s/{shop.handle} · {shop.status.replace("_", " ")}</p>
          <h1>My shop</h1>
          <p>How your shop looks to customers: name, story, logo, colours, contacts and policies.</p>
        </div>
      </div>
      <div className="lp-shop">
        <div style={{ display: "grid", gap: "1rem", alignContent: "start" }}>
          <ShopLink url={`${site.url}/s/${shop.handle}`} name={shop.name} approved={shop.status === "approved"} />
          <section className="d-card" aria-labelledby="img-h">
            <div className="d-card__head"><h2 id="img-h">Logo and cover</h2></div>
            {(["logo", "cover"] as const).map((kind) => {
              const key = kind === "logo" ? shop.logoKey : shop.coverKey;
              return (
                <div key={kind} className="lp-img">
                  {key ? <img src={`/media/shops/${shop.id}/${kind}${v}`} alt={`Current ${kind}`} className={`lp-img__${kind}`} /> : <span className={`lp-img__${kind} lp-img__none`}>No {kind}</span>}
                  {!locked && (
                    <div style={{ display: "grid", gap: ".5rem" }}>
                      <ActionForm action={uploadShopImageAction} success="Saved." reset>
                        {hidden}<input type="hidden" name="kind" value={kind} />
                        <div className="s-field">
                          <label htmlFor={`img-${kind}`}>{kind === "logo" ? "Logo (square, at least 200 × 200)" : "Cover (wide, at least 1000 × 300)"}</label>
                          <input id={`img-${kind}`} name="file" type="file" accept="image/jpeg,image/png,image/webp" />
                          <FieldError name="file" />
                        </div>
                        <div><button className="s-btn s-btn--sm s-btn--line" type="submit">Upload {kind}</button></div>
                      </ActionForm>
                      {key && (
                        <ActionForm action={removeShopImageAction} className="">
                          {hidden}<input type="hidden" name="kind" value={kind} />
                          <button className="d-link-btn" type="submit">Remove {kind}</button>
                        </ActionForm>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        </div>
        <section className="d-card" aria-labelledby="set-h">
          <div className="d-card__head"><h2 id="set-h">Shop details</h2></div>
          <ActionForm action={saveShopSettingsAction} success="Saved. Your shop page is updated.">
            {hidden}
            <fieldset disabled={locked} style={{ display: "contents" }}>
              <div className="s-field"><label htmlFor="sh-name">Shop name</label><input id="sh-name" name="name" defaultValue={shop.name} maxLength={80} /><FieldError name="name" /></div>
              <div className="s-field"><label htmlFor="sh-desc">About your shop {opt}</label><textarea id="sh-desc" name="description" rows={4} defaultValue={shop.description ?? ""} maxLength={600} /><FieldError name="description" /></div>
              <div className="p-row">
                <div className="s-field"><label htmlFor="sh-color">Brand colour {opt}</label><input id="sh-color" name="brandColor" type="color" defaultValue={shop.brandColor ?? "#0b1638"} /><FieldError name="brandColor" /></div>
                <div className="s-field"><label htmlFor="sh-email">Contact email {opt}</label><input id="sh-email" name="contactEmail" type="email" defaultValue={shop.contactEmail ?? ""} /><FieldError name="contactEmail" /></div>
              </div>
              <div className="p-row">
                <div className="s-field"><label htmlFor="sh-phone">Phone {opt}</label><input id="sh-phone" name="contactPhone" inputMode="tel" defaultValue={shop.contactPhone ?? ""} placeholder="0771234567" /><FieldError name="contactPhone" /></div>
                <div className="s-field"><label htmlFor="sh-wa">WhatsApp {opt}</label><input id="sh-wa" name="whatsapp" inputMode="tel" defaultValue={shop.whatsapp ?? ""} placeholder="0771234567" /><FieldError name="whatsapp" /></div>
              </div>
              <div className="s-field"><label htmlFor="sh-fb">Facebook page {opt}</label><input id="sh-fb" name="facebookUrl" inputMode="url" defaultValue={shop.facebookUrl ?? ""} placeholder="https://www.facebook.com/yourshop" /><FieldError name="facebookUrl" /></div>
              <div className="p-row">
                <div className="s-field"><label htmlFor="sh-ig">Instagram {opt}</label><input id="sh-ig" name="instagramUrl" inputMode="url" defaultValue={shop.instagramUrl ?? ""} placeholder="https://www.instagram.com/yourshop" /><FieldError name="instagramUrl" /></div>
                <div className="s-field"><label htmlFor="sh-tt">TikTok {opt}</label><input id="sh-tt" name="tiktokUrl" inputMode="url" defaultValue={shop.tiktokUrl ?? ""} placeholder="https://www.tiktok.com/@yourshop" /><FieldError name="tiktokUrl" /></div>
              </div>
              <div className="s-field"><label htmlFor="sh-del">Delivery information {opt}</label><textarea id="sh-del" name="deliveryPolicy" rows={3} defaultValue={shop.deliveryPolicy ?? ""} maxLength={2000} /><FieldError name="deliveryPolicy" /></div>
              <div className="s-field"><label htmlFor="sh-ret">Returns policy {opt}</label><textarea id="sh-ret" name="returnPolicy" rows={3} defaultValue={shop.returnPolicy ?? ""} maxLength={2000} /><FieldError name="returnPolicy" /></div>
              <div><button className="s-btn s-btn--ink s-btn--sm" type="submit">Save shop details</button></div>
            </fieldset>
          </ActionForm>
        </section>
      </div>
    </>
  );
}
