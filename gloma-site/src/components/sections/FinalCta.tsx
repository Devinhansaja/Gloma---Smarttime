"use client";

import { site } from "@/config/site";
import { useBackgroundVideo } from "@/hooks/useBackgroundVideo";
import { ArrowRight, PlayPause } from "@/components/ui/Icons";
import ContactForm from "./ContactForm";

export default function FinalCta() {
  const { finalCta, contact } = site;
  const { videoRef, playing, toggle, enabled } = useBackgroundVideo(finalCta.video);
  const channels = [
    contact.email && { label: "Email", value: contact.email, href: `mailto:${contact.email}` },
    contact.phone && { label: "Phone", value: contact.phone, href: `tel:${contact.phoneHref}` },
    contact.whatsapp && { label: "WhatsApp", value: "Chat with us", href: `https://wa.me/${contact.whatsapp}` },
    contact.address && { label: "Office", value: contact.address, href: "" },
  ].filter(Boolean) as { label: string; value: string; href: string }[];

  return (
    <section id="contact" className="final" data-scene="-1" aria-labelledby="final-title">
      <div className="final__media" aria-hidden="true">
        <picture>
          <source media="(max-aspect-ratio: 4/5)" srcSet={finalCta.video.posterPortrait} />
          <img src={finalCta.video.poster} alt="" loading="lazy" decoding="async" width={1920} height={1080} />
        </picture>
        {enabled && <video ref={videoRef} muted loop playsInline preload="none" tabIndex={-1} />}
        <div className="final__shade" />
      </div>

      <div className="final__hero shell">
        <h2 id="final-title" className="final__title">
          {finalCta.headline.map((l) => (
            <span className="mask" key={l}><span data-line>{l}</span>{" "}</span>
          ))}
        </h2>
        <p className="final__copy" data-reveal>{finalCta.copy}</p>
        <a href="#contact-form" className="btn btn--primary btn--xl" data-magnetic data-reveal
          onClick={(e) => {
            e.preventDefault();
            const el = document.getElementById("contact-form");
            el?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
            window.setTimeout(() => el?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true }), 700);
          }}>
          <span className="btn__label">{finalCta.cta}</span>
          <span className="btn__icon" aria-hidden="true"><ArrowRight /></span>
        </a>
        {enabled && (
          <button className="media-toggle final__toggle" onClick={toggle} aria-pressed={!playing}>
            <PlayPause playing={playing} /> <span>{playing ? "Pause motion" : "Play motion"}</span>
          </button>
        )}
      </div>

      <div id="contact-form" className="final__panel shell" tabIndex={-1}>
        <div className="final__panel-inner" data-reveal>
          <div className="final__panel-aside">
            <p className="eyebrow"><span className="dot" aria-hidden="true" /> Start a conversation</p>
            <h3>Tell us what you want to build.</h3>
            <p>Share a few details about your business and goals. Our team will follow up to discuss the right solution.</p>
            {channels.length > 0 && (
              <ul className="final__channels">
                {channels.map((c) => (
                  <li key={c.label}><span>{c.label}</span>{c.href ? <a href={c.href}>{c.value}</a> : c.value}</li>
                ))}
              </ul>
            )}
          </div>
          <ContactForm />
        </div>
      </div>
    </section>
  );
}
