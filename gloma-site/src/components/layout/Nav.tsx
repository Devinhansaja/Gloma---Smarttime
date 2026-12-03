"use client";

import { useEffect, useRef, useState } from "react";
import { site } from "@/config/site";
import { Logo } from "@/components/ui/Logo";
import { ArrowRight } from "@/components/ui/Icons";

export default function Nav() {
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [solid, setSolid] = useState(false);
  const [active, setActive] = useState("#top");
  const overlayRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  // hide on scroll down, reveal on scroll up; frosted once past the hero
  useEffect(() => {
    let lastY = window.scrollY;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const y = window.scrollY;
        setSolid(y > window.innerHeight * 0.6);
        setHidden(y > lastY && y > window.innerHeight * 0.9);
        lastY = y;
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // highlight the section in view
  useEffect(() => {
    const ids = site.nav.map((n) => n.href.slice(1));
    const els = ids.map((id) => document.getElementById(id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive("#" + e.target.id)),
      { rootMargin: "-45% 0px -50% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  // mobile overlay: scroll lock, Escape to close, focus containment
  useEffect(() => {
    if (!open) return;
    document.documentElement.classList.add("is-locked");
    const first = overlayRef.current?.querySelector<HTMLElement>("a");
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); toggleRef.current?.focus(); }
      if (e.key === "Tab" && overlayRef.current) {
        const f = [toggleRef.current!, ...overlayRef.current.querySelectorAll<HTMLElement>("a")];
        const i = f.indexOf(document.activeElement as HTMLElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.documentElement.classList.remove("is-locked"); document.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <header className="nav" data-hidden={hidden && !open} data-solid={solid || open}>
      <a className="skip-link" href="#main">Skip to content</a>
      <div className="nav__bar">
        <a href="#top" className="nav__brand" aria-label="Gloma International — back to top" onClick={() => setOpen(false)}>
          <Logo />
        </a>
        <nav className="nav__links" aria-label="Primary">
          <ul>
            {site.nav.map((n) => (
              <li key={n.href}>
                <a href={n.href} aria-current={active === n.href ? "true" : undefined}>{n.label}</a>
              </li>
            ))}
          </ul>
        </nav>
        <a href={site.navCta.href} className="nav__cta" data-magnetic>
          <span>{site.navCta.label}</span>
          <ArrowRight size={14} />
        </a>
        <button
          ref={toggleRef}
          className="nav__toggle"
          aria-expanded={open}
          aria-controls="mobile-menu"
          onClick={() => setOpen((o) => !o)}
        >
          <span className="visually-hidden">{open ? "Close menu" : "Open menu"}</span>
          <span className="nav__toggle-line" />
          <span className="nav__toggle-line" />
        </button>
      </div>

      <div id="mobile-menu" ref={overlayRef} className="menu" data-open={open} aria-hidden={!open} {...(!open ? { inert: true } : {})}>
        <nav aria-label="Mobile">
          <ol className="menu__list">
            {site.nav.map((n, i) => (
              <li key={n.href} style={{ "--i": i } as React.CSSProperties}>
                <a href={n.href} onClick={() => setOpen(false)}>
                  <span className="menu__index">{String(i + 1).padStart(2, "0")}</span>
                  {n.label}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <div className="menu__foot">
          <a href={site.navCta.href} className="btn btn--primary" onClick={() => setOpen(false)}>
            <span className="btn__label">{site.navCta.label}</span>
            <span className="btn__icon" aria-hidden="true"><ArrowRight /></span>
          </a>
          <p className="menu__tag">{site.tagline}</p>
        </div>
      </div>
    </header>
  );
}
