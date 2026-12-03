import { site } from "@/config/site";

export default function Manifesto() {
  const { lines } = site.manifesto;
  return (
    <section id="manifesto" className="manifesto" data-scene="1" aria-label="Brand manifesto">
      <div className="manifesto__sticky">
        <div className="manifesto__dawn" aria-hidden="true" />
        <div className="shell manifesto__inner">
          <p className="eyebrow manifesto__eyebrow"><span className="dot" aria-hidden="true" /> Manifesto · 001</p>
          <h2 className="manifesto__text">
            {lines.map((line, li) => (
              <span className={`manifesto__line manifesto__line--${li + 1}`} key={line}>
                {line.split(" ").map((w, wi) => (
                  <span className="manifesto__word" data-word key={wi}>{w} </span>
                ))}
              </span>
            ))}
          </h2>
          <div className="manifesto__meta" aria-hidden="true">
            <span>The Gloma Core</span>
            <span className="manifesto__progress"><span data-manifesto-bar /></span>
            <span>Form → Intelligence</span>
          </div>
        </div>
      </div>
    </section>
  );
}
