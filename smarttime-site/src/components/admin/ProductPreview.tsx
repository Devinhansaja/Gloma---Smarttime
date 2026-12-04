import { splitDescription } from "@/server/marketplace/views";
import { ORIGINS } from "@/store/data";

type Img = { id: string; width: number; height: number; tint: string | null };
type Variant = { id: string; optionLabel: string; active: boolean; recommendedCents: number | null; smartCents: number | null; costCents: number };

const rs = (cents: number) => `Rs ${(cents / 100).toLocaleString("en-LK", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const days = (n: number | null) => (n === null ? null : n === 0 ? "Same day" : `${n} working day${n === 1 ? "" : "s"}`);

/**
 * How a product will look to shoppers on smarttime.lk, built from what the supplier entered, so staff can check it
 * before approving. A static picture: nothing here can be bought.
 */
export default function ProductPreview({ p, category, images, variants }: {
  p: { name: string; description: string; brand: string | null; origin: string | null; warranty: string | null; returnPolicy: string | null; dispatchDays: number | null };
  category: string | null; images: Img[]; variants: Variant[];
}) {
  const { blurb, details } = splitDescription(p.description);
  const live = variants.filter((v) => v.active);
  const prices = live.map((v) => v.recommendedCents).filter((c): c is number => c !== null);
  const cover = images[0];
  const origin = p.origin && p.origin in ORIGINS ? ORIGINS[p.origin as keyof typeof ORIGINS].label : null;
  const facts = [
    p.warranty && ["Warranty", p.warranty], days(p.dispatchDays) && ["Dispatch", days(p.dispatchDays)!], p.returnPolicy && ["Returns", p.returnPolicy],
  ].filter(Boolean) as [string, string][];
  return (
    <div className="pv" style={{ ["--tint" as string]: cover?.tint ?? "#eceae4" }}>
      <div className="pv__media">
        {cover ? <img src={`/media/products/${cover.id}`} alt={p.name} width={cover.width} height={cover.height} /> : <div className="pv__none">No photo yet</div>}
        {images.length > 1 && (
          <ul className="pv__thumbs" aria-label="All photos">
            {images.map((i, n) => <li key={i.id}><a href={`/media/products/${i.id}`} target="_blank" rel="noopener"><img src={`/media/products/${i.id}`} alt={`Photo ${n + 1}`} width={64} height={64} loading="lazy" /></a></li>)}
          </ul>
        )}
      </div>
      <div className="pv__info">
        <p className="pv__kicker">{[category ?? "No category", origin, p.brand].filter(Boolean).join(" · ")}</p>
        <h3>{p.name}</h3>
        <p className="pv__price">
          {prices.length ? <>{live.length > 1 && prices.length > 1 && "from "}{rs(Math.min(...prices))}</> : <span className="pv__muted">Retail price not set yet</span>}
        </p>
        {blurb && <p className="pv__blurb">{blurb}</p>}
        {live.length > 1 && <p className="pv__opts">{live.map((v) => <span key={v.id}>{v.optionLabel || "Standard"}</span>)}</p>}
        {details.length > 0 && <ol className="pv__details">{details.map((d, i) => <li key={i}>{d}</li>)}</ol>}
        {facts.length > 0 && <dl className="pv__facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
        <p className="pv__note">Preview: shoppers see this with the retail price; resellers also see the company price.</p>
      </div>
    </div>
  );
}
