import { site } from "@/config/site";
import { ArrowRight, ArrowUpRight, Icon } from "@/components/ui/Icons";

export default function Categories() {
  const { categories } = site;
  return (
    <section id="categories" className="categories section" aria-labelledby="categories-title">
      <div className="container">
        <header className="section-head section-head--split">
          <div>
            <p className="kicker" data-reveal>{categories.kicker}</p>
            <h2 id="categories-title" className="h2" data-reveal>{categories.title}</h2>
          </div>
          <a href={categories.all.href} className="btn btn--outline btn--pill" data-reveal>
            {categories.all.label} <ArrowRight size={18} />
          </a>
        </header>
        <ul className="cats" data-stagger>
          {categories.items.map((c) => (
            <li key={c.label}>
              <a href={c.href} className="cat">
                <span className="cat__icon"><Icon id={c.icon} size={28} /></span>
                <span className="cat__text">
                  <span className="cat__label">{c.label}</span>
                  {"si" in c && c.si && <span className="cat__si" lang="si">{c.si}</span>}
                </span>
                <ArrowUpRight size={18} className="cat__arrow" />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
