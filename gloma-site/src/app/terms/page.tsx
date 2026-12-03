import LegalPage from "@/components/layout/LegalPage";
import { site } from "@/config/site";

export const metadata = { title: "Terms of Use", alternates: { canonical: "/terms" } };

export default function Terms() {
  return (
    <LegalPage title="Terms of Use">
      <h2>About this website</h2>
      <p>This website is operated by {site.legalName}. It provides general information about our company, services and platforms.</p>
      <h2>Information</h2>
      <p>We aim to keep information accurate and up to date, but it is provided for general purposes and does not form an offer or contract.</p>
      <h2>Third-party platforms</h2>
      <p>Links to platforms such as {site.platforms.map((p) => p.name).join(" and ")} open their own websites, which have their own terms and policies.</p>
      <h2>Intellectual property</h2>
      <p>The design, text, graphics and original motion on this website belong to {site.legalName} unless stated otherwise.</p>
    </LegalPage>
  );
}
