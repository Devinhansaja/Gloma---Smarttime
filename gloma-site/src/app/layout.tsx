import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import { site } from "@/config/site";
import "@/styles/globals.css";
import { preloadScript } from "@/lib/preload";

const display = Space_Grotesk({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-display", display: "swap" });
const body = Inter({ subsets: ["latin"], variable: "--font-body", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: `${site.name} — ${site.tagline}`, template: `%s — ${site.name}` },
  description: site.description,
  keywords: site.keywords,
  applicationName: site.name,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: site.name,
    title: `${site.name} — ${site.tagline}`,
    description: site.description,
    locale: site.locale,
    images: [{ url: "/og.jpg", width: 1200, height: 630, alt: `${site.name} — We don't follow the future. We build it.` }],
  },
  twitter: {
    card: "summary_large_image",
    title: `${site.name} — ${site.tagline}`,
    description: site.description,
    images: ["/og.jpg"],
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#050608",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

const sameAs = site.social.map((s) => s.href).filter(Boolean);
const orgJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: site.legalName,
  alternateName: site.name,
  url: site.url,
  logo: `${site.url}/icons/gloma-mark.png`,
  description: site.description,
  slogan: site.tagline,
  ...(site.contact.email ? { email: site.contact.email } : {}),
  ...(site.contact.phoneHref ? { telephone: site.contact.phoneHref } : {}),
  ...(site.contact.address ? { address: { "@type": "PostalAddress", streetAddress: site.contact.address, addressCountry: "LK" } } : { address: { "@type": "PostalAddress", addressCountry: "LK" } }),
  ...(sameAs.length ? { sameAs } : {}),
  owns: site.platforms.map((p) => ({ "@type": "WebSite", name: p.name, url: p.url })),
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: preloadScript }} />
      </head>
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }} />
        {children}
      </body>
    </html>
  );
}
