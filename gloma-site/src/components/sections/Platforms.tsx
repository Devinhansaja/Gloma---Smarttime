import Image from "next/image";
import { site } from "@/config/site";
import { ArrowUpRight } from "@/components/ui/Icons";

export default function Platforms() {
  return (
    <section id="platforms" className="platforms" data-scene="-1" aria-labelledby="platforms-title">
      <div className="shell">
        <header className="platforms__head">
          <p className="eyebrow" data-reveal><span className="dot" aria-hidden="true" /> Featured business platforms</p>
          <h2 id="platforms-title" className="section-title" data-split>Platforms we build and operate.</h2>
          <p className="platforms__lede" data-reveal>Gloma's own ventures are live, working proof of the commerce technology we build for others.</p>
        </header>

        <div className="platforms__list">
          {site.platforms.map((p, i) => (
            <article key={p.name} className="platform" data-reveal aria-labelledby={`platform-${i}`}>
              <div className="platform__meta">
                <span className="platform__index">{String(i + 1).padStart(2, "0")}</span>
                <span className="platform__cat">{p.category}</span>
              </div>
              <a className="platform__preview" href={p.url} target="_blank" rel="noopener noreferrer" tabIndex={-1} aria-hidden="true">
                <span className="platform__chrome">
                  <i /><i /><i />
                  <span className="platform__url">{p.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}</span>
                </span>
                <span className="platform__shot">
                  <Image src={p.screenshot} alt={p.screenshotAlt} width={1440} height={900} sizes="(max-width: 900px) 92vw, 52vw" />
                </span>
                <span className="platform__badge">Live site · captured Dec 2026</span>
              </a>
              <div className="platform__body">
                <h3 id={`platform-${i}`} className="platform__name">{p.name}</h3>
                <p className="platform__desc">{p.description}</p>
                <ul className="platform__highlights">
                  {p.highlights.map((h) => (<li key={h}>{h}</li>))}
                </ul>
                <a className="btn btn--ghost" href={p.url} target="_blank" rel="noopener noreferrer" data-magnetic>
                  <span className="btn__label">{p.cta}</span>
                  <span className="btn__icon" aria-hidden="true"><ArrowUpRight /></span>
                  <span className="visually-hidden"> (opens in a new tab)</span>
                </a>
                {(p.contact.phone || p.contact.email) && (
                  <p className="platform__contact">
                    {p.contact.phone && <a href={`tel:${p.contact.phoneHref}`}>{p.contact.phone}</a>}
                    {p.contact.email && <a href={`mailto:${p.contact.email}`}>{p.contact.email}</a>}
                  </p>
                )}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
