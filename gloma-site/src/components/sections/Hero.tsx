"use client";

import { useEffect, useRef, useState } from "react";
import { site } from "@/config/site";
import { Button } from "@/components/ui/Button";
import { PlayPause } from "@/components/ui/Icons";
import { useBackgroundVideo } from "@/hooks/useBackgroundVideo";

export default function Hero() {
  const { hero } = site;
  const sectionRef = useRef<HTMLElement>(null);
  const { videoRef, playing, toggle, enabled } = useBackgroundVideo(hero.video, { eager: true });
  const [ready, setReady] = useState(false);

  // layered cursor-responsive depth (pointer devices only)
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || !window.matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) return;
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const r = el.getBoundingClientRect();
        el.style.setProperty("--mx", ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
        el.style.setProperty("--my", ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
      });
    };
    el.addEventListener("pointermove", onMove);
    return () => el.removeEventListener("pointermove", onMove);
  }, []);

  useEffect(() => setReady(true), []);

  return (
    <section id="top" ref={sectionRef} className="hero" data-scene="-1" aria-labelledby="hero-title" data-ready={ready}>
      <div className="hero__media" aria-hidden="true">
        <picture className="hero__poster">
          <source media="(max-aspect-ratio: 4/5)" srcSet={hero.video.posterPortrait} />
          <img src={hero.video.poster} alt="" fetchPriority="high" decoding="async" width={1920} height={1080} />
        </picture>
        {enabled && (
          <video ref={videoRef} className="hero__video" muted loop playsInline preload="none" aria-hidden="true" tabIndex={-1} />
        )}
        <div className="hero__shade" />
        <div className="hero__light" />
        <div className="hero__grid" />
      </div>

      <div className="hero__content shell">
        <p className="eyebrow hero__eyebrow" data-hero-item>
          <span className="dot" aria-hidden="true" /> {hero.eyebrow}
        </p>
        <h1 id="hero-title" className="hero__title">
          {hero.headline.map((line, i) => (
            <span className="mask" key={line}>
              <span className={`hero__line hero__line--${i + 1}`} data-hero-line>{line}</span>{" "}
            </span>
          ))}
        </h1>
        <div className="hero__lower">
          <p className="hero__copy" data-hero-item>{hero.copy}</p>
          <div className="hero__ctas" data-hero-item>
            <Button href={hero.primaryCta.href}>{hero.primaryCta.label}</Button>
            <Button href={hero.secondaryCta.href} variant="ghost">{hero.secondaryCta.label}</Button>
          </div>
        </div>
      </div>

      <div className="hero__hud shell" data-hero-item>
        <a href="#manifesto" className="scroll-cue">
          <span className="scroll-cue__line" aria-hidden="true" />
          <span>Scroll to enter</span>
        </a>
        <span className="hero__coord" aria-hidden="true">GLM—001 · CORE ONLINE</span>
        {enabled && (
          <button className="media-toggle" onClick={toggle} aria-pressed={!playing}>
            <PlayPause playing={playing} />
            <span>{playing ? "Pause motion" : "Play motion"}</span>
          </button>
        )}
      </div>
    </section>
  );
}
