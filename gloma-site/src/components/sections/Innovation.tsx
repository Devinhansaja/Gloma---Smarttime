import SectionVideo from "@/components/ui/SectionVideo";
import { site } from "@/config/site";

export default function Innovation() {
  const { innovation } = site;
  return (
    <section id="innovation" className="innov" data-scene="-1" aria-labelledby="innov-title">
      <div className="innov__sticky">
        <SectionVideo clip={innovation.video} tone="deep" />
        <div className="innov__frame" aria-hidden="true">
          <span className="innov__corner innov__corner--tl" />
          <span className="innov__corner innov__corner--tr" />
          <span className="innov__corner innov__corner--bl" />
          <span className="innov__corner innov__corner--br" />
        </div>
        <div className="shell innov__inner">
          <p className="eyebrow"><span className="dot" aria-hidden="true" /> {innovation.eyebrow}</p>
          <h2 id="innov-title" className="innov__title" data-innov-title>
            <span>Enter</span> <span>the next</span> <span className="outline">era</span>
          </h2>
          <ol className="innov__chapters">
            {innovation.chapters.map((c, i) => (
              <li key={c.title} className="innov__chapter" data-innov-chapter={i}>
                <span className="innov__chapter-i">{String(i + 1).padStart(2, "0")} / {String(innovation.chapters.length).padStart(2, "0")}</span>
                <h3>{c.title}</h3>
                <p>{c.copy}</p>
              </li>
            ))}
          </ol>
          <div className="innov__hud" aria-hidden="true">
            <span>Depth</span>
            <span className="innov__meter"><span data-innov-bar /></span>
            <span data-innov-depth>000 m</span>
          </div>
        </div>
      </div>
    </section>
  );
}
