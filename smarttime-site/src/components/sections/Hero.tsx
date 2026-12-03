"use client";

import { useEffect, useState } from "react";
import { site } from "@/config/site";
import BgVideo from "@/components/ui/BgVideo";
import { ArrowRight } from "@/components/ui/Icons";

export default function Hero() {
  const { hero } = site;
  const [i, setI] = useState(0);

  // rotating word (paused for reduced motion and while the tab is hidden)
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => { if (!document.hidden) setI((n) => (n + 1) % hero.rotating.length); }, 2400);
    return () => window.clearInterval(id);
  }, [hero.rotating.length]);

  return (
    <section id="top" className="hero" aria-labelledby="hero-title">
      <BgVideo clip={hero.video} eager priority className="hero__media" />
      <div className="hero__shade" aria-hidden="true" />

      <div className="hero__content container">
        <p className="hero__eyebrow" data-hero>
          <span className="pulse" aria-hidden="true" /> {hero.eyebrow}
        </p>
        <h1 id="hero-title" className="hero__title" data-hero>
          <span className="hero__lead">{hero.lead}</span>
          <span className="hero__line2">
            {hero.rotatingPrefix}{" "}
            <span className="rotator" aria-hidden="true">
              {hero.rotating.map((w, n) => (
                <span key={w} className="rotator__word" data-state={n === i ? "in" : n === (i - 1 + hero.rotating.length) % hero.rotating.length ? "out" : "idle"}>{w}</span>
              ))}
            </span>
            <span className="sr-only">{hero.rotating[0]}</span>
          </span>
        </h1>
        <p className="hero__copy" data-hero>{hero.copy}</p>
        <div className="hero__ctas" data-hero>
          {hero.ctas.map((c) => (
            <a key={c.label} href={c.href} className={`btn btn--pill btn--${c.kind}`}>
              {c.label} {c.kind === "primary" && <ArrowRight size={18} />}
            </a>
          ))}
        </div>
      </div>

      <a href="#about" className="hero__scroll" aria-label="Scroll to About">
        <span />
      </a>
    </section>
  );
}
