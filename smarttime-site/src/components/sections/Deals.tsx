import { site } from "@/config/site";
import BgVideo from "@/components/ui/BgVideo";
import { ArrowRight } from "@/components/ui/Icons";

export default function Deals() {
  const { deals } = site;
  return (
    <section className="deals" aria-labelledby="deals-title">
      <div className="container">
        <div className="deals__card" data-reveal="zoom">
          <BgVideo clip={deals.video} className="deals__media" />
          <div className="deals__shade" aria-hidden="true" />
          <div className="deals__content">
            <p className="deals__eyebrow">{deals.eyebrow}</p>
            <h2 id="deals-title" className="h2">{deals.title}</h2>
            <a href={deals.cta.href} className="btn btn--pill btn--light">
              {deals.cta.label} <ArrowRight size={18} />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
