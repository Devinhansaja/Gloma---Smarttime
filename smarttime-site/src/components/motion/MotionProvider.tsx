"use client";

import { useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

/**
 * Scroll choreography with GSAP + ScrollTrigger on native scrolling.
 * Content is visible without JavaScript; nothing animates for prefers-reduced-motion.
 * Below-the-fold set-up runs when the main thread is idle.
 */
export default function MotionProvider() {
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();
    const idle = (fn: () => void) => {
      if ("requestIdleCallback" in window) { const id = window.requestIdleCallback(fn, { timeout: 1200 }); return () => window.cancelIdleCallback(id); }
      const id = setTimeout(fn, 250); return () => clearTimeout(id);
    };

    mm.add("(prefers-reduced-motion: no-preference)", (ctx) => {
      // hero intro
      gsap.fromTo("[data-hero]", { y: 34, opacity: 0 }, { y: 0, opacity: 1, duration: 1.1, ease: "power3.out", stagger: 0.12, delay: 0.1 });
      gsap.fromTo(".hero .bgv", { scale: 1.12 }, { scale: 1, duration: 2.4, ease: "power2.out" });

      const cancel = idle(() => ctx.add(() => {
        // hero media drifts slower than the page
        gsap.to(".hero .bgv", { yPercent: 14, ease: "none", scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true } });

        // single reveals
        gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((el) => {
          const kind = el.dataset.reveal;
          const from = kind === "left" ? { x: -50, opacity: 0 } : kind === "zoom" ? { scale: 0.92, opacity: 0 } : { y: 36, opacity: 0 };
          gsap.fromTo(el, from, { x: 0, y: 0, scale: 1, opacity: 1, duration: 1.05, ease: "power3.out", scrollTrigger: { trigger: el, start: "top 88%", once: true } });
        });

        // staggered groups
        gsap.utils.toArray<HTMLElement>("[data-stagger]").forEach((group) => {
          gsap.fromTo(group.children, { y: 40, opacity: 0 }, {
            y: 0, opacity: 1, duration: 0.8, ease: "power3.out", stagger: { each: 0.06, amount: 0.45 },
            scrollTrigger: { trigger: group, start: "top 92%", once: true },
          });
        });

        // elements that play a CSS animation once on screen (order tracker)
        gsap.utils.toArray<HTMLElement>("[data-inview]").forEach((el) => {
          el.dataset.inview = "wait";
          ScrollTrigger.create({ trigger: el, start: "top 80%", once: true, onEnter: () => { el.dataset.inview = "in"; } });
        });

        // counters
        gsap.utils.toArray<HTMLElement>("[data-count]").forEach((el) => {
          const end = Number(el.dataset.count);
          const o = { v: 0 };
          gsap.to(o, {
            v: end, duration: 1.6, ease: "power2.out",
            onUpdate: () => { el.textContent = el.dataset.format ? Math.round(o.v).toLocaleString("en-LK") : String(Math.round(o.v)); },
            scrollTrigger: { trigger: el, start: "top 90%", once: true },
          });
        });

        // about footage parallax + final CTA zoom-out
        gsap.fromTo(".about__media .bgv", { yPercent: -6 }, { yPercent: 6, ease: "none", scrollTrigger: { trigger: ".about", start: "top bottom", end: "bottom top", scrub: true } });
        gsap.fromTo(".cta .bgv", { scale: 1.15 }, { scale: 1, ease: "none", scrollTrigger: { trigger: ".cta", start: "top bottom", end: "center center", scrub: true } });
        gsap.fromTo(".deals__card", { clipPath: "inset(6% 6% 6% 6% round 32px)" }, { clipPath: "inset(0% 0% 0% 0% round 28px)", ease: "none", scrollTrigger: { trigger: ".deals", start: "top bottom", end: "center center", scrub: true } });

        ScrollTrigger.refresh();
      }));
      return () => cancel();
    });

    const refresh = () => ScrollTrigger.refresh();
    document.fonts?.ready.then(refresh);
    window.addEventListener("load", refresh);
    return () => { mm.revert(); window.removeEventListener("load", refresh); };
  }, []);

  return null;
}
