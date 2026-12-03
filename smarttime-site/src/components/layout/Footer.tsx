import { site } from "@/config/site";
import Logo from "@/components/ui/Logo";
import { WhatsApp } from "@/components/ui/Icons";

export default function Footer() {
  const { contact } = site;
  const contacts = [
    contact.phone && { label: "Phone", value: contact.phone, href: `tel:${contact.phone.replace(/\s/g, "")}` },
    contact.email && { label: "E-mail", value: contact.email, href: `mailto:${contact.email}` },
    contact.address && { label: "Address", value: contact.address, href: "" },
  ].filter(Boolean) as { label: string; value: string; href: string }[];
  const socials = site.social.filter((s) => s.href);

  return (
    <>
      <footer className="footer">
        <div className="container footer__grid">
          <div className="footer__brand">
            <Logo tone="light" />
            <p>{site.description}</p>
            {site.operator && <p className="footer__op">{site.operator}</p>}
          </div>

          <nav aria-label="Footer" className="footer__col">
            <h2>Explore</h2>
            <ul>{site.nav.map((n) => <li key={n.href}><a href={n.href}>{n.label}</a></li>)}</ul>
          </nav>

          <nav aria-label="Store" className="footer__col">
            <h2>Smarttime.lk</h2>
            <ul>
              <li><a href={site.links.store}>Shop now</a></li>
              <li><a href={site.links.createShop}>Create your own shop</a></li>
              <li><a href={site.links.signIn}>Sign in</a></li>
            </ul>
          </nav>

          <div className="footer__col">
            <h2>Contact</h2>
            {contacts.length ? (
              <ul>
                {contacts.map((c) => (
                  <li key={c.label}><span className="footer__label">{c.label}</span>{c.href ? <a href={c.href}>{c.value}</a> : c.value}</li>
                ))}
              </ul>
            ) : (
              <p className="footer__muted">Questions? Start with the <a href="#faq">FAQ</a>.</p>
            )}
            {socials.length > 0 && (
              <ul className="footer__social">
                {socials.map((s) => <li key={s.label}><a href={s.href} rel="noopener" target="_blank">{s.label}</a></li>)}
              </ul>
            )}
          </div>
        </div>
        <div className="container footer__base">
          <p>© {new Date().getFullYear()} Smarttime.lk. All rights reserved.</p>
          <a href="#top">Back to top ↑</a>
        </div>
      </footer>

      {contact.whatsapp && (
        <a className="wa" href={`https://wa.me/${contact.whatsapp}`} target="_blank" rel="noopener" aria-label="Chat with Smarttime on WhatsApp">
          <WhatsApp />
        </a>
      )}
    </>
  );
}
