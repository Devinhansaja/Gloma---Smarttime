import { site } from "@/config/site";
import BgVideo from "@/components/ui/BgVideo";
import { ArrowRight } from "@/components/ui/Icons";

export default function FinalCta() {
  const { cta } = site;
  return (
    <section id="start" className="cta" aria-labelledby="cta-title">
      <BgVideo clip={cta.video} className="cta__media" />
      <div className="cta__shade" aria-hidden="true" />
      <div className="container cta__content">
        <h2 id="cta-title" className="cta__title">
          {cta.title.map((l, n) => (
            <span key={l} className={n === cta.title.length - 1 ? "accent-light" : undefined} data-reveal>{l} </span>
          ))}
        </h2>
        <p className="cta__copy" data-reveal>{cta.copy}</p>
        <div className="cta__ctas" data-reveal>
          <a href={cta.primary.href} className="btn btn--pill btn--primary btn--lg">{cta.primary.label} <ArrowRight size={20} /></a>
          <a href={cta.secondary.href} className="btn btn--pill btn--light btn--lg">{cta.secondary.label}</a>
        </div>
      </div>
    </section>
  );
}
