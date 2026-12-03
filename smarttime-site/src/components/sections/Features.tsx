import { site } from "@/config/site";
import { Icon } from "@/components/ui/Icons";

export default function Features() {
  const { features } = site;
  return (
    <section id="features" className="features section" aria-labelledby="features-title">
      <div className="container">
        <header className="section-head">
          <p className="kicker" data-reveal>{features.kicker}</p>
          <h2 id="features-title" className="h2" data-reveal>{features.title}</h2>
          <p className="section-head__intro" data-reveal>{features.intro}</p>
        </header>
        <ul className="features__grid" data-stagger>
          {features.items.map((f, n) => (
            <li key={f.title} className="feature">
              <span className="feature__icon"><Icon id={f.icon} size={26} /></span>
              <span className="feature__n" aria-hidden="true">{String(n + 1).padStart(2, "0")}</span>
              <h3>{f.title}</h3>
              <p>{f.copy}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
