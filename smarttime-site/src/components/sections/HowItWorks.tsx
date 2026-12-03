"use client";

import { useEffect, useRef, useState } from "react";
import { site } from "@/config/site";
import BgVideo from "@/components/ui/BgVideo";

/**
 * Sticky film frame + four steps. The frame shows the footage for the step under the
 * reading line; only the active step's video is mounted, the others show their posters.
 */
export default function HowItWorks() {
  const { how } = site;
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.step)); }),
      { rootMargin: "-45% 0px -45% 0px" },
    );
    refs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <section id="how" className="how section" aria-labelledby="how-title">
      <div className="container">
        <header className="section-head section-head--light">
          <p className="kicker" data-reveal>{how.kicker}</p>
          <h2 id="how-title" className="h2" data-reveal>{how.title}</h2>
        </header>

        <div className="how__grid">
          <div className="how__frame" aria-hidden="true">
            {how.steps.map((s, n) => (
              <img key={s.title} src={s.video.poster} alt="" className="how__poster" data-on={n === active} loading="lazy" decoding="async" width={1920} height={1080} />
            ))}
            <BgVideo key={active} clip={how.steps[active].video} className="how__video" control={false} />
            <div className="how__frame-ui">
              <span className="how__count">{String(active + 1).padStart(2, "0")} <i>/ {String(how.steps.length).padStart(2, "0")}</i></span>
              <span className="how__bar"><span style={{ transform: `scaleX(${(active + 1) / how.steps.length})` }} /></span>
            </div>
          </div>

          <ol className="how__steps">
            {how.steps.map((s, n) => (
              <li key={s.title} ref={(el) => { refs.current[n] = el; }} data-step={n} className="how__step" data-on={n === active}>
                <span className="how__n">{String(n + 1).padStart(2, "0")}</span>
                <div>
                  <h3>{s.title}</h3>
                  <p>{s.copy}</p>
                </div>
                <img src={s.video.poster} alt="" className="how__step-img" loading="lazy" decoding="async" width={1920} height={1080} />
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
