import { site } from "@/config/site";
import { Logo } from "@/components/ui/Logo";

export default function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="legal shell" id="main">
      <a href="/" className="legal__back"><Logo /></a>
      <p className="eyebrow">{site.legalName}</p>
      <h1>{title}</h1>
      <p className="legal__note">Draft — this policy must be reviewed and approved by the company before publication.</p>
      <div className="legal__body">{children}</div>
      <p><a href="/">← Back to home</a></p>
    </main>
  );
}
