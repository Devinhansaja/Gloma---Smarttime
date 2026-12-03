import { site } from "@/config/site";

export default function WhyGloma() {
  return (
    <section id="why" className="why" data-scene="-1" aria-labelledby="why-title">
      <div className="why__sticky">
        <div className="shell why__head">
          <p className="eyebrow"><span className="dot" aria-hidden="true" /> Why Gloma</p>
          <h2 id="why-title" className="section-title">Six principles behind everything we build.</h2>
        </div>
        <div className="why__viewport">
          <ol className="why__track" data-why-track>
            {site.why.map((w, i) => (
              <li key={w.word} className="why__panel">
                <span className="why__i">{String(i + 1).padStart(2, "0")}</span>
                <span className="why__word" aria-hidden="true">{w.word}</span>
                <h3 className="why__line">{w.line}</h3>
                <p className="why__copy">{w.copy}</p>
              </li>
            ))}
          </ol>
        </div>
        <div className="shell why__progress" aria-hidden="true"><span data-why-bar /></div>
      </div>
    </section>
  );
}
