import { site } from "@/config/site";
import { Glyph } from "@/components/ui/Icons";
import SectionVideo from "@/components/ui/SectionVideo";

const GLYPH: Record<string, string> = {
  "solution-ai": "ai",
  "solution-commerce": "commerce",
  "solution-systems": "automation",
  "solution-marketing": "marketing",
};

function Head({ s }: { s: (typeof site.solutions)[number] }) {
  return (
    <p className="sol__kicker" data-reveal>
      <span className="sol__kicker-glyph"><Glyph id={GLYPH[s.id]} size={18} /></span>
      <span>{s.index}</span>
      <span className="sol__kicker-sep" aria-hidden="true" />
      <span>{s.kicker}</span>
    </p>
  );
}

function Points({ points, className = "" }: { points: string[]; className?: string }) {
  return (
    <ul className={`sol__points ${className}`} aria-label="Capabilities">
      {points.map((p, i) => (
        <li key={p} data-reveal data-point={i}>
          <span className="sol__point-i">{String(i + 1).padStart(2, "0")}</span>
          {p}
        </li>
      ))}
    </ul>
  );
}

/** Splits the headline into three editorial lines; the middle word is outlined. */
function editorialLines(h: string) {
  const w = h.split(" ");
  if (w.length < 5) return [h];
  return [w.slice(0, 3).join(" "), w[3], w.slice(4).join(" ")];
}

export default function Solutions() {
  const [ai, commerce, systems, marketing] = site.solutions;
  return (
    <div id="solutions" className="solutions">
      <header className="solutions__intro shell" data-scene="-1">
        <p className="eyebrow" data-reveal><span className="dot" aria-hidden="true" /> Business solutions</p>
        <h2 className="solutions__title" data-split>Four ways we build what comes next.</h2>
      </header>

      {/* 01 — split composition with a giant outlined index */}
      <section id={ai.id} className="sol sol--split" data-scene="-1" aria-labelledby={`${ai.id}-h`}>
        <SectionVideo clip={ai.video} />
        <div className="shell sol__grid">
          <span className="sol__index" aria-hidden="true" data-parallax="-0.25">{ai.index}</span>
          <div className="sol__body">
            <Head s={ai} />
            <h3 id={`${ai.id}-h`} className="sol__headline" data-split>{ai.headline}</h3>
            <p className="sol__copy" data-reveal>{ai.copy}</p>
            <Points points={ai.points} className="sol__points--grid" />
          </div>
        </div>
      </section>

      {/* 02 — centred full-bleed statement with a moving capability rail */}
      <section id={commerce.id} className="sol sol--center" data-scene="-1" aria-labelledby={`${commerce.id}-h`}>
        <SectionVideo clip={commerce.video} />
        <div className="shell sol__stack">
          <Head s={commerce} />
          <h3 id={`${commerce.id}-h`} className="sol__headline sol__headline--xl" data-split>{commerce.headline}</h3>
          <p className="sol__copy sol__copy--center" data-reveal>{commerce.copy}</p>
        </div>
        <div className="sol__rail" aria-hidden="true">
          <div className="sol__rail-track">
            {[0, 1].map((k) => (
              <span key={k}>
                {commerce.points.map((p) => (<span key={p} className="sol__rail-item">{p}<i /></span>))}
              </span>
            ))}
          </div>
        </div>
        <Points points={commerce.points} className="visually-hidden" />
      </section>

      {/* 03 — interactive process panel + right-aligned narrative */}
      <section id={systems.id} className="sol sol--panel" data-scene="-1" aria-labelledby={`${systems.id}-h`}>
        <SectionVideo clip={systems.video} />
        <div className="shell sol__grid sol__grid--reverse">
          <div className="sol__body">
            <Head s={systems} />
            <h3 id={`${systems.id}-h`} className="sol__headline" data-split>{systems.headline}</h3>
            <p className="sol__copy" data-reveal>{systems.copy}</p>
            <Points points={systems.points} />
          </div>
          <figure className="flow" data-reveal aria-label="Diagram: scattered tools flow into one Gloma system that produces clear outputs">
            <svg viewBox="0 0 420 360" role="img" aria-hidden="true">
              <defs>
                <linearGradient id="flowLine" x1="0" x2="1">
                  <stop offset="0" stopColor="#315CFF" stopOpacity="0.15" />
                  <stop offset="1" stopColor="#00E5FF" stopOpacity="0.9" />
                </linearGradient>
              </defs>
              {["Sheets", "Orders", "Stock", "Customers"].map((label, i) => {
                const y = 60 + i * 80;
                return (
                  <g key={label} className="flow__in" data-flow={i}>
                    <rect x="8" y={y - 16} width="104" height="32" rx="2" />
                    <text x="20" y={y + 5}>{label}</text>
                    <path d={`M112 ${y} C 170 ${y}, 160 180, 205 180`} className="flow__path" />
                  </g>
                );
              })}
              <g className="flow__core">
                <rect x="205" y="140" width="90" height="80" rx="2" />
                <text x="250" y="176" textAnchor="middle">ONE</text>
                <text x="250" y="194" textAnchor="middle">SYSTEM</text>
              </g>
              {["Reports", "Automation", "Clarity"].map((label, i) => {
                const y = 100 + i * 80;
                return (
                  <g key={label} className="flow__out">
                    <path d={`M295 180 C 330 180, 320 ${y}, 340 ${y}`} className="flow__path flow__path--out" />
                    <circle cx="346" cy={y} r="4" />
                    <text x="356" y={y + 4}>{label}</text>
                  </g>
                );
              })}
            </svg>
            <figcaption>Process view · hover a capability</figcaption>
          </figure>
        </div>
      </section>

      {/* 04 — editorial, oversized type */}
      <section id={marketing.id} className="sol sol--editorial" data-scene="-1" aria-labelledby={`${marketing.id}-h`}>
        <SectionVideo clip={marketing.video} />
        <div className="shell">
          <Head s={marketing} />
          <h3 id={`${marketing.id}-h`} className="sol__headline sol__headline--editorial">
            {editorialLines(marketing.headline).map((l, i) => (
              <span className="mask" key={l}><span data-line className={i === 1 ? "outline" : undefined}>{l}</span>{" "}</span>
            ))}
          </h3>
          <div className="sol__editorial-foot">
            <p className="sol__copy" data-reveal>{marketing.copy}</p>
            <ul className="sol__tags" aria-label="Capabilities">
              {marketing.points.map((p) => (<li key={p} data-reveal>{p}</li>))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
