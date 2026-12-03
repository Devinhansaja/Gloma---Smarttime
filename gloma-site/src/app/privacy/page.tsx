import LegalPage from "@/components/layout/LegalPage";
import { site } from "@/config/site";

export const metadata = { title: "Privacy Policy", alternates: { canonical: "/privacy" } };

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy">
      <h2>What we collect</h2>
      <p>When you use the contact form we receive the details you choose to submit: your name, email address, company, area of interest and message.</p>
      <h2>How we use it</h2>
      <p>We use these details only to reply to your enquiry and discuss the services you asked about. We do not sell your information.</p>
      <h2>Storage and processors</h2>
      <p>Form submissions are delivered through the form service configured by {site.legalName}. Details of that provider will be listed here once confirmed.</p>
      <h2>Cookies</h2>
      <p>This website does not set advertising or tracking cookies. Your browser's session storage is used only to remember that the intro animation has already been shown.</p>
      <h2>Your rights</h2>
      <p>You can ask us to access, correct or delete the information you sent us by contacting {site.legalName}{site.contact.email ? ` at ${site.contact.email}` : ""}.</p>
    </LegalPage>
  );
}
