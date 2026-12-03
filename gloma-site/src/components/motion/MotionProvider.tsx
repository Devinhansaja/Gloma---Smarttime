"use client";

import { useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

/**
 * All scroll choreography lives here (GSAP + ScrollTrigger, native scrolling).
 * Elements are only hidden by JavaScript at start-up, so every piece of content
 * stays visible without JS, and nothing animates for prefers-reduced-motion.
 */
export default function MotionProvider() {
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const root = document.documentElement;
    root.classList.add("js-motion");

    // split [data-split] headings into masked words (once)
    document.querySelectorAll<HTMLElement>("[data-split]").forEach((el) => {
      if (el.dataset.splitDone) return;
      el.dataset.splitDone = "1";
      const words = (el.textContent || "").trim().split(/\s+/);
      el.innerHTML = words.map((w) => `<span class="mask"><span class="w">${w.replace(/</g, "&lt;")}</span></span>`).join(" ");
    });

    const mm = gsap.matchMedia();
    const cleanups: (() => void)[] = [];

    // run non-critical setup when the main thread is free, so it doesn't compete with hydration and first paint
    const idle = (fn: () => void) => {
      if ("requestIdleCallback" in window) { const id = window.requestIdleCallback(fn, { timeout: 1200 }); return () => window.cancelIdleCallback(id); }
      const id = setTimeout(fn, 300); return () => clearTimeout(id);
    };

    mm.add("(prefers-reduced-motion: no-preference)", (ctx) => {
      /* ---------- hero intro, after the preloader if one is showing ---------- */
      gsap.set("[data-hero-line]", { yPercent: 115 });
      gsap.set("[data-hero-item]", { y: 24, opacity: 0 });
      const intro = () =>
        gsap.timeline({ delay: 0.05 })
          .to("[data-hero-line]", { yPercent: 0, duration: 1.3, ease: "expo.out", stagger: 0.1 })
          .to("[data-hero-item]", { y: 0, opacity: 1, duration: 1, ease: "power3.out", stagger: 0.08 }, "-=0.95");
      if (root.dataset.preload === "1") {
        const mo = new MutationObserver(() => { if (root.dataset.preload !== "1") { mo.disconnect(); intro(); } });
        mo.observe(root, { attributes: true, attributeFilter: ["data-preload"] });
        cleanups.push(() => mo.disconnect());
      } else intro();

      const cancelIdle = idle(() => ctx.add(() => {
        /* ---------- generic reveals ---------- */
        gsap.set("[data-reveal]", { y: 28, opacity: 0 });
        ScrollTrigger.batch("[data-reveal]", {
          start: "top 90%",
          once: true,
          onEnter: (els) => gsap.to(els, { y: 0, opacity: 1, duration: 1, ease: "power3.out", stagger: 0.07, overwrite: true }),
        });

        document.querySelectorAll<HTMLElement>("[data-split]").forEach((el) => {
          const w = el.querySelectorAll(".w");
          gsap.set(w, { yPercent: 110 });
          ScrollTrigger.create({
            trigger: el, start: "top 88%", once: true,
            onEnter: () => gsap.to(w, { yPercent: 0, duration: 1.1, ease: "expo.out", stagger: 0.045 }),
          });
        });

        document.querySelectorAll<HTMLElement>(".sol--editorial h3, .final__title").forEach((el) => {
          const lines = el.querySelectorAll("[data-line]");
          gsap.set(lines, { yPercent: 110 });
          ScrollTrigger.create({
            trigger: el, start: "top 85%", once: true,
            onEnter: () => gsap.to(lines, { yPercent: 0, duration: 1.3, ease: "expo.out", stagger: 0.12 }),
          });
        });

        /* ---------- manifesto: words light up with scroll ---------- */
        const words = gsap.utils.toArray<HTMLElement>("[data-word]");
        if (words.length) {
          gsap.set(words, { opacity: 0.48 }); // ≥3:1 contrast even before it lights up
          const tl = gsap.timeline({ scrollTrigger: { trigger: "#manifesto", start: "top top", end: "bottom bottom", scrub: 0.6 } });
          tl.to(words, { opacity: 1, stagger: 0.5, duration: 1, ease: "none" }, 0)
            .fromTo(".manifesto__dawn", { opacity: 0 }, { opacity: 1, duration: words.length * 0.5, ease: "none" }, 0)
            .fromTo("[data-manifesto-bar]", { scaleX: 0 }, { scaleX: 1, duration: words.length * 0.5 + 0.5, ease: "none" }, 0);
        }

        /* ---------- parallax numbers ---------- */
        document.querySelectorAll<HTMLElement>("[data-parallax]").forEach((el) => {
          gsap.fromTo(el, { yPercent: 0 }, {
            yPercent: parseFloat(el.dataset.parallax || "0") * 100, ease: "none",
            scrollTrigger: { trigger: el.closest("section"), start: "top bottom", end: "bottom top", scrub: true },
          });
        });

        /* ---------- innovation chapters ---------- */
        const chapters = gsap.utils.toArray<HTMLElement>("[data-innov-chapter]");
        if (chapters.length) {
          const depth = document.querySelector<HTMLElement>("[data-innov-depth]");
          const tl = gsap.timeline({
            scrollTrigger: {
              trigger: "#innovation", start: "top top", end: "bottom bottom", scrub: 0.5,
              onUpdate: (s) => { if (depth) depth.textContent = `${String(Math.round(s.progress * 999)).padStart(3, "0")} m`; },
            },
          });
          tl.fromTo("[data-innov-title]", { scale: 0.92, opacity: 1, filter: "blur(0px)" }, { scale: 1.35, opacity: 0, filter: "blur(8px)", duration: 0.9, ease: "power1.in" }, 0.15);
          chapters.forEach((c, i) => {
            const at = 1.05 + i * 1.2;
            tl.fromTo(c, { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.45, ease: "power2.out" }, at);
            if (i < chapters.length - 1) tl.to(c, { opacity: 0, y: -40, duration: 0.4, ease: "power2.in" }, at + 0.85);
          });
          tl.fromTo("[data-innov-bar]", { scaleX: 0 }, { scaleX: 1, duration: tl.duration(), ease: "none" }, 0);
        }

        /* ---------- footer wordmark ---------- */
        gsap.fromTo("[data-wordmark]", { yPercent: 35, opacity: 0.2 }, {
          yPercent: 0, opacity: 1, ease: "none",
          scrollTrigger: { trigger: ".footer", start: "top bottom", end: "bottom bottom", scrub: true },
        });
        ScrollTrigger.refresh();
      }));
      return () => cancelIdle();
    });

    /* ---------- horizontal "Why Gloma" track on wide screens ---------- */
    mm.add("(min-width: 900px) and (prefers-reduced-motion: no-preference)", () => {
      const section = document.querySelector<HTMLElement>("#why");
      const track = document.querySelector<HTMLElement>("[data-why-track]");
      if (!section || !track) return;
      section.classList.add("why--horizontal");
      const distance = () => track.scrollWidth - window.innerWidth + 64;
      const size = () => { section.style.height = `${distance() + window.innerHeight * 1.15}px`; };
      size();
      const tween = gsap.to(track, {
        x: () => -distance(), ease: "none",
        scrollTrigger: { trigger: section, start: "top top", end: "bottom bottom", scrub: 0.4, invalidateOnRefresh: true, onRefreshInit: size },
      });
      gsap.fromTo("[data-why-bar]", { scaleX: 0 }, { scaleX: 1, ease: "none", scrollTrigger: { trigger: section, start: "top top", end: "bottom bottom", scrub: true } });
      return () => { tween.kill(); section.classList.remove("why--horizontal"); section.style.height = ""; gsap.set(track, { clearProps: "transform" }); };
    });

    /* ---------- magnetic buttons + cursor light (fine pointers only) ---------- */
    mm.add("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)", () => {
      const els = Array.from(document.querySelectorAll<HTMLElement>("[data-magnetic]"));
      const offs = els.map((el) => {
        const xTo = gsap.quickTo(el, "x", { duration: 0.6, ease: "power3.out" });
        const yTo = gsap.quickTo(el, "y", { duration: 0.6, ease: "power3.out" });
        const move = (e: PointerEvent) => {
          const r = el.getBoundingClientRect();
          xTo((e.clientX - (r.left + r.width / 2)) * 0.22);
          yTo((e.clientY - (r.top + r.height / 2)) * 0.35);
        };
        const leave = () => { gsap.to(el, { x: 0, y: 0, duration: 0.9, ease: "elastic.out(1, 0.4)" }); };
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerleave", leave);
        return () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); };
      });
      let raf = 0;
      const light = (e: PointerEvent) => {
        if (raf) return;
        raf = requestAnimationFrame(() => {
          raf = 0;
          root.style.setProperty("--cx", `${e.clientX}px`);
          root.style.setProperty("--cy", `${e.clientY}px`);
        });
      };
      window.addEventListener("pointermove", light, { passive: true });
      root.classList.add("has-cursor-light");
      return () => { offs.forEach((o) => o()); window.removeEventListener("pointermove", light); root.classList.remove("has-cursor-light"); };
    });

    const refresh = () => ScrollTrigger.refresh();
    document.fonts?.ready.then(refresh);
    window.addEventListener("load", refresh);

    return () => {
      mm.revert();
      cleanups.forEach((c) => c());
      window.removeEventListener("load", refresh);
    };
  }, []);

  return <div className="cursor-light" aria-hidden="true" />;
}
