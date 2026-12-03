import { site } from "@/config/site";
import { Plus } from "@/components/ui/Icons";

export default function Faq() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: site.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
  return (
    <section id="faq" className="faq section" aria-labelledby="faq-title">
      <div className="container container--narrow">
        <header className="section-head">
          <p className="kicker" data-reveal>FAQ</p>
          <h2 id="faq-title" className="h2" data-reveal>Questions, <span className="accent">answered</span></h2>
        </header>
        <div className="faq__list" data-stagger>
          {site.faq.map((f, n) => (
            <details key={f.q} className="faq__item" open={n === 0}>
              <summary>
                <span>{f.q}</span>
                <span className="faq__icon" aria-hidden="true"><Plus size={18} /></span>
              </summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </section>
  );
}
