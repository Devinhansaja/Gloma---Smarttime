"use client";

import { useEffect, useRef } from "react";
import { LogoMark } from "@/components/ui/Logo";

/**
 * Branded intro shown once per browser session, only while fonts and the hero
 * poster are still loading (never longer than ~1.8s). Skipped entirely for
 * repeat views and for visitors who prefer reduced motion — see the inline
 * script in the layout that sets html[data-preload].
 */

export default function Preloader() {
  const barRef = useRef<HTMLSpanElement>(null);
  const numRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (root.dataset.preload !== "1") return;
    let p = 0;
    let done = false;
    let raf = 0;
    const started = performance.now();
    const tick = () => {
      const elapsed = performance.now() - started;
      const goal = done ? 100 : Math.min(88, elapsed / 12);
      p += (goal - p) * 0.14;
      if (barRef.current) barRef.current.style.transform = `scaleX(${p / 100})`;
      if (numRef.current) numRef.current.textContent = String(Math.round(p)).padStart(3, "0");
      if (done && p > 99.2) {
        root.dataset.preload = "out";
        window.setTimeout(() => { delete root.dataset.preload; }, 900);
        try { sessionStorage.setItem("gloma-intro", "1"); } catch {}
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const poster = document.querySelector<HTMLImageElement>(".hero__poster img");
    const ready = Promise.all([
      document.fonts?.ready ?? Promise.resolve(),
      poster && !poster.complete ? new Promise((r) => { poster.addEventListener("load", r, { once: true }); poster.addEventListener("error", r, { once: true }); }) : Promise.resolve(),
      new Promise((r) => setTimeout(r, 450)),
    ]);
    const cap = new Promise((r) => setTimeout(r, 1400));
    Promise.race([ready, cap]).then(() => { done = true; });
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="preloader" aria-hidden="true">
      <div className="preloader__inner">
        <LogoMark size={44} className="preloader__mark" />
        <div className="preloader__meta">
          <span>GLOMA INTERNATIONAL</span>
          <span ref={numRef} className="preloader__num">000</span>
        </div>
        <div className="preloader__track"><span ref={barRef} className="preloader__bar" /></div>
        <div className="preloader__foot">Building digital futures</div>
      </div>
    </div>
  );
}
