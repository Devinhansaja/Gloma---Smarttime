"use client";

import { useId, useState } from "react";
import { site } from "@/config/site";

export default function Faq() {
  const [open, setOpen] = useState<number>(0);
  const base = useId();
  return (
    <section id="faq" className="faq" data-scene="-1" aria-labelledby="faq-title">
      <div className="shell faq__grid">
        <div className="faq__head">
          <p className="eyebrow" data-reveal><span className="dot" aria-hidden="true" /> FAQ</p>
          <h2 id="faq-title" className="section-title" data-split>Questions, answered.</h2>
        </div>
        <div className="faq__list">
          {site.faq.map((f, i) => {
            const isOpen = open === i;
            const bid = `${base}-b${i}`, pid = `${base}-p${i}`;
            return (
              <div key={f.q} className="faq__item" data-open={isOpen} data-reveal>
                <h3>
                  <button id={bid} aria-expanded={isOpen} aria-controls={pid} onClick={() => setOpen(isOpen ? -1 : i)}>
                    <span className="faq__i">{String(i + 1).padStart(2, "0")}</span>
                    <span className="faq__q">{f.q}</span>
                    <span className="faq__icon" aria-hidden="true" />
                  </button>
                </h3>
                <div id={pid} role="region" aria-labelledby={bid} className="faq__panel" {...(!isOpen ? { inert: true } : {})}>
                  <div><p>{f.a}</p></div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: site.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
          }),
        }}
      />
    </section>
  );
}
