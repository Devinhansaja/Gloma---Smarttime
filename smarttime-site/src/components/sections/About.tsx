import { site } from "@/config/site";
import BgVideo from "@/components/ui/BgVideo";

export default function About() {
  const { about } = site;
  return (
    <section id="about" className="about section" aria-labelledby="about-title">
      <div className="container about__grid">
        <div className="about__media" data-reveal="left">
          <BgVideo clip={about.video} className="about__video" />
          <div className="about__badge" aria-hidden="true">
            <img src="/brand/mark.png" alt="" width={44} height={39} />
            <span><b>Shop for everyone</b>Smarttime.lk</span>
          </div>
        </div>

        <div className="about__body">
          <p className="kicker" data-reveal>{about.kicker}</p>
          <h2 id="about-title" className="h2" data-reveal>
            {about.title[0]} <span className="accent">{about.title[1]}</span>
          </h2>
          {about.body.map((p) => (
            <p key={p.slice(0, 20)} className="lead" data-reveal>{p}</p>
          ))}
          <dl className="stats" data-stagger>
            {about.stats.map((s) => (
              <div key={s.label} className="stat">
                <dt className="sr-only">{s.label}</dt>
                <dd>
                  <span className="stat__num"><span data-count={s.value}>{s.value}</span>{s.suffix}</span>
                  <span className="stat__label" aria-hidden="true">{s.label}</span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
