import { site } from "@/config/site";

export default function About() {
  const { about } = site;
  return (
    <section id="about" className="about" data-scene="-1" aria-labelledby="about-title">
      <div className="shell about__grid">
        <div className="about__aside">
          <p className="eyebrow" data-reveal><span className="dot" aria-hidden="true" /> {about.eyebrow}</p>
          <p className="about__legal" data-reveal>{site.legalName}</p>
        </div>
        <div className="about__main">
          <h2 id="about-title" className="about__title" data-split>{about.title}</h2>
          <p className="about__intro" data-reveal>{about.intro}</p>
          <dl className="about__blocks">
            {about.blocks.map((b, i) => (
              <div key={b.label} className="about__block" data-reveal>
                <dt><span>{String(i + 1).padStart(2, "0")}</span>{b.label}</dt>
                <dd>{b.text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
