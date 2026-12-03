import { site } from "@/config/site";
import { Logo } from "@/components/ui/Logo";
import { ArrowUpRight } from "@/components/ui/Icons";

export default function Footer() {
  const { contact } = site;
  const socials = site.social.filter((s) => s.href);
  const year = new Date().getFullYear();
  return (
    <footer className="footer" data-scene="-1">
      <div className="shell footer__grid">
        <div className="footer__brand">
          <Logo />
          <p>{site.footer.blurb}</p>
        </div>
        <nav className="footer__col" aria-label="Footer">
          <h2>Navigate</h2>
          <ul>{site.nav.map((n) => (<li key={n.href}><a href={n.href}>{n.label}</a></li>))}</ul>
        </nav>
        <div className="footer__col">
          <h2>Platforms</h2>
          <ul>
            {site.platforms.map((p) => (
              <li key={p.name}>
                <a href={p.url} target="_blank" rel="noopener noreferrer">{p.name} <ArrowUpRight size={12} /><span className="visually-hidden"> (opens in a new tab)</span></a>
              </li>
            ))}
          </ul>
        </div>
        <div className="footer__col">
          <h2>Contact</h2>
          <ul>
            {contact.email && <li><a href={`mailto:${contact.email}`}>{contact.email}</a></li>}
            {contact.phone && <li><a href={`tel:${contact.phoneHref}`}>{contact.phone}</a></li>}
            {contact.address && <li>{contact.address}</li>}
            <li><a href="#contact-form">Send us a message</a></li>
          </ul>
          {socials.length > 0 && (
            <ul className="footer__social" aria-label="Social media">
              {socials.map((s) => (<li key={s.label}><a href={s.href} target="_blank" rel="noopener noreferrer">{s.label}</a></li>))}
            </ul>
          )}
        </div>
      </div>
      <div className="shell footer__legal">
        <p>© {year} {site.legalName}. All rights reserved.</p>
        <ul>
          <li><a href="/privacy">Privacy Policy</a></li>
          <li><a href="/terms">Terms of Use</a></li>
          <li><a href="#top">Back to top ↑</a></li>
        </ul>
      </div>
      <div className="footer__wordmark" aria-hidden="true">
        <span data-wordmark>GLOMA</span>
      </div>
    </footer>
  );
}
