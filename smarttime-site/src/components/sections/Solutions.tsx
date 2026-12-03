import { site } from "@/config/site";
import { ArrowRight, Check } from "@/components/ui/Icons";

export default function Solutions() {
  const { solutions } = site;
  return (
    <section id="solutions" className="solutions section" aria-labelledby="solutions-title">
      <div className="container">
        <header className="section-head">
          <p className="kicker" data-reveal>{solutions.kicker}</p>
          <h2 id="solutions-title" className="h2" data-reveal>{solutions.title}</h2>
        </header>
        <div className="solutions__grid" data-stagger>
          {solutions.items.map((s) => (
            <article key={s.title} className={`panel panel--${s.tone}`}>
              <h3>{s.title}</h3>
              <p>{s.copy}</p>
              <ul>
                {s.points.map((p) => (
                  <li key={p}><Check size={20} /> {p}</li>
                ))}
              </ul>
              <a href={s.cta.href} className="panel__cta">
                {s.cta.label} <ArrowRight size={18} />
              </a>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
