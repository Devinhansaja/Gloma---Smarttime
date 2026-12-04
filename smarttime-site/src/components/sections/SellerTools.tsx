import { site } from "@/config/site";
import { ArrowRight, Check, Icon } from "@/components/ui/Icons";

const rs = (n: number) => n.toLocaleString("en-LK");

/** "Built for sellers": profit per product and order tracking, drawn as an illustrative dashboard. */
export default function SellerTools() {
  const t = site.sellerTools;
  const profit = t.example.selling - t.example.smart;
  return (
    <section id="sellers" className="tools section" aria-labelledby="tools-title">
      <div className="container tools__grid">
        <div className="tools__text">
          <p className="kicker" data-reveal>{t.kicker}</p>
          <h2 id="tools-title" className="h2" data-reveal>
            {t.title[0]}<br /><span className="accent">{t.title[1]}</span>
          </h2>
          <p className="lead" data-reveal>{t.copy}</p>
          <ul className="tools__points" data-stagger>
            {t.points.map((p) => (
              <li key={p}><Check size={20} /> {p}</li>
            ))}
          </ul>
          <a className="btn btn--pill btn--primary" href={t.cta.href} data-reveal>
            {t.cta.label} <ArrowRight size={18} />
          </a>
        </div>

        {/* Illustration of the seller screens; the figures are an example, not real data. */}
        <div className="tools__stage" data-reveal="zoom">
          <figure className="tcard tcard--product" aria-label={`Example: selling price Rs ${rs(t.example.selling)}, Company price Rs ${rs(t.example.smart)}, your profit Rs ${rs(profit)}`}>
            <span className="tcard__tag">Example</span>
            <div className="tcard__thumb" aria-hidden="true"><Icon id="box" size={40} /></div>
            <div className="tcard__body" aria-hidden="true">
              <p className="tcard__title">{t.example.product}</p>
              <dl className="tcard__prices">
                <div><dt>Selling price</dt><dd>Rs {rs(t.example.selling)}</dd></div>
                <div><dt>Company price</dt><dd className="is-smart">Rs {rs(t.example.smart)}</dd></div>
                <div className="is-profit"><dt>Your profit</dt><dd>Rs <span data-count={profit} data-format="lk">{rs(profit)}</span></dd></div>
              </dl>
              <div className="tcard__share">
                <span className="chip chip--fb">Share</span>
                <span className="chip chip--wa">WhatsApp</span>
              </div>
            </div>
          </figure>

          <figure className="tcard tcard--order" data-inview aria-label={`Example order moving through ${t.statuses.join(", ")}`}>
            <div className="tcard__row" aria-hidden="true">
              <span className="tcard__title"><Icon id="truck" size={20} /> Order tracking</span>
              <span className="tcard__tag tcard__tag--inline">Example</span>
            </div>
            <ol className="track" aria-hidden="true">
              {t.statuses.map((s, n) => (
                <li key={s} style={{ ["--d" as string]: `${0.35 + n * 0.45}s` }}><span className="track__dot" />{s}</li>
              ))}
              <span className="track__line"><span className="track__fill" /></span>
            </ol>
            <dl className="tcard__meta" aria-hidden="true">
              <div><dt>Courier</dt><dd>Assigned</dd></div>
              <div><dt>Tracking ID</dt><dd>On every order</dd></div>
              <div><dt>Payment</dt><dd>Cash on delivery</dd></div>
            </dl>
          </figure>
        </div>
      </div>
    </section>
  );
}
