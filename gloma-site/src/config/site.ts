/**
 * GLOMA INTERNATIONAL — CENTRAL SITE CONFIGURATION
 * -------------------------------------------------
 * Every piece of company information, navigation, copy, contact detail and
 * platform link shown on the website is read from this file.
 *
 * RULES FOR EDITORS
 *  - Only add facts that the company has verified.
 *  - Leave a field as an empty string ("") when the value is not confirmed.
 *    Empty contact or social fields are hidden from the page automatically.
 *  - Never add statistics, testimonials, awards or client logos that are not real.
 *
 * Items marked `// DRAFT — needs approval` are copy written for the launch
 * version that the company should review before going live.
 */

export type NavItem = { label: string; href: string };

/** Bump when re-encoding media: /videos and /posters are served with immutable cache headers. */
const MEDIA_V = "2";

/** A looping background clip encoded by scripts/encode-footage.sh (one landscape cut for all screens).
 *  webm: false when the VP9 file came out larger than the MP4 (busy footage). */
const clip = (name: string, { webm = true } = {}) => {
  const src = { ...(webm && { webm: `/videos/${name}.webm?v=${MEDIA_V}` }), mp4: `/videos/${name}.mp4?v=${MEDIA_V}` };
  return { landscape: src, portrait: src, poster: `/posters/${name}.webp?v=${MEDIA_V}`, posterPortrait: `/posters/${name}.webp?v=${MEDIA_V}` };
};

export const site = {
  /* ------------------------------------------------------------------ */
  /* Identity                                                            */
  /* ------------------------------------------------------------------ */
  name: "Gloma International",
  legalName: "Gloma International (Pvt) Ltd",
  shortName: "GLOMA",
  tagline: "Building Digital Futures",
  // Production URL used for canonical links, sitemap and Open Graph.
  // TODO: replace with the real domain before deployment.
  url: process.env.NEXT_PUBLIC_SITE_URL || "https://www.gloma.example",
  locale: "en_LK",
  country: "Sri Lanka",
  description:
    "Gloma International (Pvt) Ltd builds digital futures through AI automation, digital commerce, custom business systems, digital marketing and technology development.",
  keywords: [
    "Gloma International",
    "AI automation Sri Lanka",
    "e-commerce platforms",
    "custom business software",
    "digital marketing",
    "technology development",
    "Bizonline.lk",
    "Smarttime.lk",
  ],

  /* ------------------------------------------------------------------ */
  /* Contact — VERIFY BEFORE PUBLISHING                                  */
  /* No verified Gloma contact details were found during research, so    */
  /* these are intentionally empty. Empty values are hidden on the page. */
  /* ------------------------------------------------------------------ */
  contact: {
    email: "", // e.g. "hello@yourdomain.lk"
    phone: "", // e.g. "+94 11 000 0000" (display format)
    phoneHref: "", // e.g. "+94110000000"
    whatsapp: "", // e.g. "94770000000" (digits only, used for wa.me links)
    address: "", // e.g. "Colombo, Sri Lanka"
    hours: "",
    /**
     * Contact form endpoint. The form POSTs JSON to this URL.
     * Works with Formspree ("https://formspree.io/f/xxxx"), Basin, Getform,
     * a serverless function, or your own API. Can also be set through the
     * NEXT_PUBLIC_CONTACT_ENDPOINT environment variable.
     * While empty, the form validates input but clearly tells the visitor
     * that online submission is not connected yet. It never fakes success.
     */
    formEndpoint: process.env.NEXT_PUBLIC_CONTACT_ENDPOINT || "",
  },

  social: [
    // Add only verified official profiles. Empty hrefs are hidden.
    { label: "LinkedIn", href: "" },
    { label: "Facebook", href: "" },
    { label: "Instagram", href: "" },
    { label: "YouTube", href: "" },
  ] as NavItem[],

  /* ------------------------------------------------------------------ */
  /* Navigation                                                          */
  /* ------------------------------------------------------------------ */
  nav: [
    { label: "Home", href: "#top" },
    { label: "About", href: "#about" },
    { label: "Ecosystem", href: "#ecosystem" },
    { label: "Solutions", href: "#solutions" },
    { label: "Innovation", href: "#innovation" },
    { label: "Contact", href: "#contact" },
  ] as NavItem[],
  navCta: { label: "Explore the Future", href: "#ecosystem" },

  /* ------------------------------------------------------------------ */
  /* Hero                                                                */
  /* ------------------------------------------------------------------ */
  hero: {
    eyebrow: "Gloma International — Building Digital Futures",
    headline: ["We don't follow", "the future.", "We build it."],
    copy: "Transforming businesses through artificial intelligence, digital commerce and next-generation technology.",
    primaryCta: { label: "Explore Our Ecosystem", href: "#ecosystem" },
    secondaryCta: { label: "Discover Our Solutions", href: "#solutions" },
    video: {
      landscape: {
        av1: `/videos/hero-1080.av1.webm?v=${MEDIA_V}`,
        webm: `/videos/hero-1080.webm?v=${MEDIA_V}`,
        mp4: `/videos/hero-1080.mp4?v=${MEDIA_V}`,
      },
      portrait: {
        mp4: `/videos/hero-portrait.mp4?v=${MEDIA_V}`,
      },
      poster: `/posters/hero.webp?v=${MEDIA_V}`,
      posterPortrait: `/posters/hero-portrait.webp?v=${MEDIA_V}`,
    },
  },

  manifesto: {
    lines: ["Technology is not just a tool.", "It is the architecture", "of tomorrow."],
  },

  /* ------------------------------------------------------------------ */
  /* Ecosystem                                                           */
  /* ------------------------------------------------------------------ */
  ecosystem: {
    eyebrow: "The Gloma Digital Ecosystem",
    title: "One core. Six connected disciplines.",
    intro:
      "Every Gloma capability connects back to a single core, so intelligence, commerce and operations work as one system instead of separate projects.",
    center: "Gloma International",
    nodes: [
      {
        id: "ai",
        label: "Artificial Intelligence",
        short: "AI",
        description:
          "AI automation that takes repetitive work off your team: smart workflows, assistants and data-driven decisions.",
        href: "#solution-ai",
        linkLabel: "See AI Automation",
      },
      {
        id: "commerce",
        label: "Digital Commerce",
        short: "Commerce",
        description:
          "E-commerce platforms that let businesses open, run and grow online stores, including Gloma's own marketplaces.",
        href: "#solution-commerce",
        linkLabel: "See Digital Commerce",
      },
      {
        id: "automation",
        label: "Business Automation",
        short: "Automation",
        description:
          "Custom digital management systems that connect operations, inventory, orders and reporting in one place.",
        href: "#solution-systems",
        linkLabel: "See Business Systems",
      },
      {
        id: "marketing",
        label: "Digital Marketing",
        short: "Marketing",
        description: "Digital marketing and branding that give businesses a clear voice and a measurable presence online.",
        href: "#solution-marketing",
        linkLabel: "See Digital Marketing",
      },
      {
        id: "technology",
        label: "Technology Development",
        short: "Technology",
        description: "Design and engineering of web platforms, applications and integrations built around real business needs.",
        href: "#innovation",
        linkLabel: "Enter the Innovation Lab",
      },
      {
        id: "education",
        label: "Digital Education",
        short: "Education",
        description: "Digital education that helps people and businesses build the skills to use new technology with confidence.",
        href: "#about",
        linkLabel: "About Gloma",
      },
    ],
  },

  /* ------------------------------------------------------------------ */
  /* Solutions                                                           */
  /* ------------------------------------------------------------------ */
  solutions: [
    {
      id: "solution-ai",
      index: "01",
      kicker: "AI Automation",
      headline: "Intelligence Without Limits.",
      copy: "We design AI-driven automation that handles routine work, connects your data and helps your team act faster on what matters.",
      points: ["Workflow automation", "AI assistants & chat", "Document & data processing", "Decision support"],
      scene: 3,
      video: clip("sol-ai", { webm: false }),
    },
    {
      id: "solution-commerce",
      index: "02",
      kicker: "Digital Commerce",
      headline: "Commerce Without Boundaries.",
      copy: "From a first online shop to a multi-vendor marketplace, we build and operate commerce platforms made for local businesses.",
      points: ["Online stores", "Marketplaces", "Mobile-ready storefronts", "Order & catalogue tools"],
      scene: 4,
      video: clip("sol-commerce"),
    },
    {
      id: "solution-systems",
      index: "03",
      kicker: "Business Systems",
      headline: "Complexity Made Simple.",
      copy: "Custom digital management systems that bring scattered spreadsheets, tools and processes into one clear platform.",
      points: ["Inventory & orders", "Customer management", "Reporting dashboards", "System integration"],
      scene: 5,
      video: clip("sol-systems", { webm: false }),
    },
    {
      id: "solution-marketing",
      index: "04",
      kicker: "Digital Marketing",
      headline: "Make Your Brand Impossible to Ignore.",
      copy: "Brand identity, content and performance marketing that turn attention into customers across every digital channel.",
      points: ["Brand identity", "Social & content", "Performance campaigns", "Search visibility"],
      scene: 6,
      video: clip("sol-marketing"),
    },
  ],

  /* ------------------------------------------------------------------ */
  /* Platforms — verified from the live websites (Dec 2026)              */
  /* ------------------------------------------------------------------ */
  platforms: [
    {
      name: "Bizonline.lk",
      url: "https://www.bizonline.lk/",
      category: "E-commerce platform",
      description:
        "A locally built e-commerce solution where sellers can create their own subdomain shop in minutes, with mobile app support and a low entry cost.",
      highlights: ["Create your own shop", "Subdomain storefronts", "Mobile app support"],
      screenshot: "/images/platforms/bizonline.webp",
      screenshotAlt: "Screenshot of the Bizonline.lk home page showing its product marketplace",
      cta: "Visit Bizonline.lk",
      // Contact details published on bizonline.lk (verified Dec 2026)
      contact: { phone: "011 711 0174", phoneHref: "+94117110174", email: "info@bizonline.lk" },
    },
    {
      name: "Smarttime.lk",
      url: "https://smarttime.lk/index.php",
      category: "Online marketplace",
      description:
        "“Shop for everyone” — an online marketplace for imported, branded and locally made products across a wide range of categories, with shop creation for sellers.",
      highlights: ["Imported & local products", "Wide category range", "Create your own shop"],
      screenshot: "/images/platforms/smarttime.webp",
      screenshotAlt: "Screenshot of the Smarttime.lk home page showing product categories",
      cta: "Visit Smarttime.lk",
      contact: { phone: "", phoneHref: "", email: "" },
    },
  ],

  /* ------------------------------------------------------------------ */
  /* Innovation                                                          */
  /* ------------------------------------------------------------------ */
  innovation: {
    eyebrow: "The Innovation Experience",
    video: clip("innovation", { webm: false }),
    title: "Enter the next era",
    chapters: [
      { title: "Intelligence that learns", copy: "Systems that improve with every interaction, not every upgrade." },
      { title: "Infrastructure that scales", copy: "Platforms engineered to grow from one store to an entire ecosystem." },
      { title: "Experiences that connect", copy: "Technology designed around the people who use it every day." },
    ],
  },

  /* ------------------------------------------------------------------ */
  /* Why Gloma — value proposition (no metrics until verified)            */
  /* ------------------------------------------------------------------ */
  why: [
    { word: "Technology", line: "Technology-driven solutions", copy: "We start from what modern technology makes possible, then shape it around your business." },
    { word: "Business", line: "Business-focused innovation", copy: "Every system we build is measured against one test: does it move the business forward?" },
    { word: "Connected", line: "Connected digital ecosystems", copy: "Commerce, automation, data and marketing designed to work together, not in silos." },
    { word: "Scalable", line: "Scalable infrastructure", copy: "Foundations that hold up as you add products, customers, branches and channels." },
    { word: "Creative", line: "Creative thinking", copy: "Design and storytelling are part of the engineering, not an afterthought." },
    { word: "Long-term", line: "Long-term partnerships", copy: "We stay after launch: improving, supporting and growing what we build with you." },
  ],

  /* ------------------------------------------------------------------ */
  /* About — DRAFT — needs approval                                      */
  /* ------------------------------------------------------------------ */
  about: {
    eyebrow: "About the company",
    title: "A technology company building Sri Lanka's digital future.",
    intro:
      "Gloma International (Pvt) Ltd brings together AI automation, digital commerce, custom business systems, digital marketing, technology development and digital education under one roof, and operates its own commerce platforms including Bizonline.lk and Smarttime.lk.",
    blocks: [
      { label: "Vision", text: "A future where every business, of any size, can compete with world-class digital capability." },
      { label: "Mission", text: "To design, build and operate technology that makes businesses more intelligent, more connected and easier to run." },
      { label: "Philosophy", text: "Build what we would use ourselves. Our own platforms are where our ideas are tested before they reach clients." },
      { label: "Technology direction", text: "AI-first automation, connected commerce infrastructure and systems designed to scale from day one." },
    ],
  },

  /* ------------------------------------------------------------------ */
  /* FAQ                                                                 */
  /* ------------------------------------------------------------------ */
  faq: [
    {
      q: "What does Gloma International do?",
      a: "Gloma International (Pvt) Ltd is a technology company working across AI automation, e-commerce platforms, custom digital management systems, digital marketing and branding, business innovation, technology development and digital education.",
    },
    {
      q: "What AI automation solutions are available?",
      a: "We design automation around your workflows: automating repetitive tasks, AI assistants and chat, document and data processing, and decision-support tools that connect to the systems you already use. Every project starts with a review of where automation will save the most time.",
    },
    {
      q: "Can Gloma develop custom business software?",
      a: "Yes. We build custom digital management systems such as inventory, order, customer and reporting platforms, and integrate them with existing tools and e-commerce channels.",
    },
    {
      q: "What e-commerce platforms does Gloma operate?",
      a: "Gloma operates Bizonline.lk, a locally built platform where sellers can create their own online shop, and Smarttime.lk, an online marketplace for imported, branded and locally made products.",
    },
    {
      q: "How can businesses work with Gloma?",
      a: "Start a conversation through the contact form on this page. Tell us about your business and what you want to achieve, and our team will follow up to discuss the right solution.",
    },
  ],

  /* ------------------------------------------------------------------ */
  /* Final CTA                                                           */
  /* ------------------------------------------------------------------ */
  finalCta: {
    headline: ["The next move", "is yours."],
    copy: "Let's build what comes next.",
    cta: "Start a Conversation",
    video: {
      landscape: { webm: `/videos/horizon-1080.webm?v=${MEDIA_V}`, mp4: `/videos/horizon-1080.mp4?v=${MEDIA_V}` },
      portrait: { webm: `/videos/horizon-portrait.webm?v=${MEDIA_V}`, mp4: `/videos/horizon-portrait.mp4?v=${MEDIA_V}` },
      poster: `/posters/horizon.webp?v=${MEDIA_V}`,
      posterPortrait: `/posters/horizon-portrait.webp?v=${MEDIA_V}`,
    },
    interests: [
      "AI Automation",
      "E-commerce Platform",
      "Custom Business System",
      "Digital Marketing & Branding",
      "Technology Development",
      "Digital Education",
      "Something else",
    ],
  },

  footer: {
    blurb: "Gloma International (Pvt) Ltd — building digital futures through AI, commerce and next-generation technology.",
  },
};

export type Site = typeof site;
