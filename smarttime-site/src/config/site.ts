/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  Smarttime.lk landing page: ALL editable content lives in this file.
 *
 *  Facts here were read from https://smarttime.lk/index.php (3 Dec 2026).
 *  Anything that could not be verified there is left empty and is hidden on
 *  the page until you fill it in (phone, WhatsApp, email, address, socials).
 *  Lines marked CONFIRM describe the dropshipping service: check them before launch.
 * ─────────────────────────────────────────────────────────────────────────────
 */

// All links stay inside this redesign (store at /shop, sign-up at /create-shop). Nothing points to the live smarttime.lk.
const ST = "/shop";
const SIGNUP = "/create-shop";
const cat = (q: string) => `/shop?${q}`;

/** Bump after re-encoding media: /videos and /posters are cached as immutable. */
const V = "2";

export type Rendition = { src: string; type: "av1" | "mp4"; h: number };
export type Clip = { landscape: Rendition[]; portrait?: Rendition[]; poster: string; poster2160?: string; posterPortrait?: string };

/** A clip encoded by scripts/encode-footage.sh at the given heights. */
const clip = (name: string, heights: number[], opts: { portrait?: boolean; mp4Max?: number } = {}): Clip => {
  const mp4Max = opts.mp4Max ?? 1440;
  const landscape: Rendition[] = [];
  for (const h of heights) {
    landscape.push({ src: `/videos/${name}-${h}.av1.webm?v=${V}`, type: "av1", h });
    if (h <= mp4Max) landscape.push({ src: `/videos/${name}-${h}.mp4?v=${V}`, type: "mp4", h });
  }
  return {
    landscape,
    portrait: opts.portrait
      ? [
          { src: `/videos/${name}-portrait.av1.webm?v=${V}`, type: "av1", h: 1920 },
          { src: `/videos/${name}-portrait.mp4?v=${V}`, type: "mp4", h: 1920 },
        ]
      : undefined,
    poster: `/posters/${name}.webp?v=${V}`,
    poster2160: `/posters/${name}-2160.webp?v=${V}`,
    posterPortrait: opts.portrait ? `/posters/${name}-portrait.webp?v=${V}` : undefined,
  };
};

export const site = {
  name: "Smarttime.lk",
  url: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3100", // set to the final domain when you deploy
  tagline: "Shop for everyone",
  description:
    "Smarttime.lk is a Sri Lankan online marketplace and dropshipping platform. Open your own shop, choose from imported, locally made and branded products across 101+ categories, and start selling online.",
  operator: "A Gloma International (Pvt) Ltd platform", // CONFIRM

  links: {
    store: ST,
    createShop: SIGNUP,
    signIn: "/signin",
  },

  contact: {
    phone: "", // e.g. "+94 11 000 0000": hidden until set
    whatsapp: "", // international format without +, e.g. "94770000000": shows the floating WhatsApp button
    email: "",
    address: "",
  },
  social: [
    { label: "Facebook", href: "" },
    { label: "Instagram", href: "" },
    { label: "TikTok", href: "" },
    { label: "YouTube", href: "" },
  ],

  nav: [
    { label: "About", href: "#about" },
    { label: "Features", href: "#features" },
    { label: "For resellers", href: "#sellers" },
    { label: "Categories", href: "#categories" },
    { label: "How it works", href: "#how" },
    { label: "FAQ", href: "#faq" },
  ],

  hero: {
    eyebrow: "Sri Lanka's dropshipping marketplace",
    lead: "Start selling online.",
    rotatingPrefix: "Without the",
    rotating: ["stock.", "warehouse.", "upfront cost.", "guesswork."],
    copy:
      "Open your own shop on Smarttime, pick products from a catalogue of imported, locally made and branded goods, and sell them to your customers. You don't need to buy stock first.", // CONFIRM
    ctas: [
      { label: "Create your own shop", href: SIGNUP, kind: "primary" },
      { label: "Shop now", href: ST, kind: "light" },
      { label: "How it works", href: "#how", kind: "ghost" },
    ],
    video: clip("hero", [2160, 1440, 1080], { portrait: true }),
  },

  about: {
    kicker: "About Smarttime",
    title: ["An online store for everyone.", "A business for anyone."],
    body: [
      "Smarttime.lk brings shoppers and resellers to one Sri Lankan marketplace. Customers browse, search and order from a wide catalogue. Resellers open their own shop and sell the same products without holding inventory.",
      "The catalogue spans imported items, locally manufactured goods and branded products, organised in Sinhala and English categories so every customer finds what they need.",
    ],
    // Figures shown on smarttime.lk on 3 Dec 2026. Update them as the catalogue grows.
    stats: [
      { value: 101, suffix: "+", label: "Product categories" },
      { value: 14, suffix: "", label: "Main departments" },
      { value: 3, suffix: "", label: "Origins: imported, local & branded" },
      { value: 50, suffix: "+", label: "Products in the catalogue" },
    ],
    video: clip("seller", [1440, 1080]),
  },

  features: {
    kicker: "Why Smarttime",
    title: "Everything you need to sell online",
    intro: "The tools resellers already use on Smarttime.lk, from listing a product to getting paid.",
    // From the store's seller and admin screens (screen recording, 3 Dec 2026).
    items: [
      { icon: "store", title: "Your own shop link", copy: "Every reseller gets a shop on Smarttime with its own link to share with customers." },
      { icon: "coins", title: "See your profit first", copy: "Each product shows its selling price, your Company price and the profit you make, before you sell it." },
      { icon: "box", title: "No upfront stock", copy: "Sell from the Smarttime catalogue without buying inventory first. That is the dropshipping model." },
      { icon: "share", title: "One-tap sharing", copy: "Share any product to Facebook or WhatsApp straight from its page." },
      { icon: "truck", title: "Cash on delivery & tracking", copy: "Customers pay cash on delivery. Every order gets a courier and a tracking ID." },
      { icon: "receipt", title: "Invoices & payouts", copy: "A printable invoice for every order, and your profits paid out to you." }, // CONFIRM payout wording
    ],
  },

  sellerTools: {
    kicker: "Built for resellers",
    title: ["Know your profit.", "Track every order."],
    copy: "Every product in the catalogue shows what you sell it for, what it costs you and what you keep. Once a customer orders, you follow it from Pending to Courier to Delivered.",
    points: ["Selling price, Company price and profit on every product", "Courier name and tracking ID on every order", "Printable invoice for each order", "Order history in your account"],
    example: { product: "Example product", selling: 4250, smart: 3500 },
    statuses: ["Pending", "Courier", "Delivered"],
    cta: { label: "Create your own shop", href: SIGNUP },
  },

  categories: {
    kicker: "Shop by category",
    title: "101+ categories. One marketplace.",
    items: [
      { label: "Imported items", si: "ආනයනය කළ භාණ්ඩ", href: cat("origin=imported"), icon: "plane" },
      { label: "Locally made", si: "දේශීය නිෂ්පාදිත භාණ්ඩ", href: cat("origin=local"), icon: "leaf" },
      { label: "Branded items", href: cat("origin=branded"), icon: "badge" },
      { label: "Home appliances", href: cat("cat=home"), icon: "home" },
      { label: "Kitchen appliances", href: cat("cat=kitchen"), icon: "kettle" },
      { label: "Automotive", href: cat("cat=automotive"), icon: "car" },
      { label: "Mobile accessories", href: cat("cat=mobile"), icon: "phone" },
      { label: "Smart watches", href: cat("cat=watches"), icon: "watch" },
      { label: "Security cameras", href: cat("cat=security"), icon: "camera" },
      { label: "Fashion", href: cat("cat=fashion"), icon: "shirt" },
      { label: "Health & beauty", href: cat("cat=beauty"), icon: "sparkle" },
      { label: "Kids & toys", href: cat("cat=kids"), icon: "toy" },
    ],
    all: { label: "Browse all categories", href: ST },
  },

  how: {
    kicker: "How dropshipping works",
    title: "From sign-up to doorstep in four steps",
    steps: [
      { title: "Create your shop", copy: "Sign up through Create your own shop. Your shop gets its own link on Smarttime.", video: clip("seller", [1440, 1080]) },
      { title: "Choose your products", copy: "Pick products from the catalogue. Each one shows your Company price and the profit you make on it.", video: clip("warehouse", [1440, 1080]) },
      { title: "Share and sell", copy: "Share products to Facebook and WhatsApp in one tap. Customers order and pay cash on delivery.", video: clip("dispatch", [1440, 1080]) },
      { title: "We deliver, you earn", copy: "The order goes out by courier with a tracking ID. Follow it to Delivered, and your profit is paid out to you.", video: clip("delivery", [1440, 1080]) }, // CONFIRM
    ],
  },

  solutions: {
    kicker: "Two ways to use Smarttime",
    title: "Sell with us, or shop with us",
    items: [
      {
        tone: "navy",
        title: "Dropshipping for resellers",
        copy: "Launch an online business without inventory. Open your shop, choose products and focus on finding customers.",
        points: ["Your own shop link", "Profit shown on every product", "One-tap Facebook & WhatsApp sharing", "No stock to buy upfront"],
        cta: { label: "Create your own shop", href: SIGNUP },
      },
      {
        tone: "blue",
        title: "Shopping for everyone",
        copy: "Browse imported, locally made and branded products with deal prices, then order online in a few taps.",
        points: ["Search and browse 101+ categories", "Cash on delivery", "Sale prices on many products", "Order history and receipts"],
        cta: { label: "Start shopping", href: ST },
      },
    ],
  },

  deals: {
    eyebrow: "Catch big deals now",
    title: "Sale prices across the catalogue",
    cta: { label: "Shop the deals", href: "/shop?sort=deals" },
    video: clip("deals", [1440, 1080]),
  },

  faq: [
    {
      q: "What is dropshipping on Smarttime?",
      a: "Dropshipping is a way to sell online without holding stock. You open a shop on Smarttime and list products from the Smarttime catalogue. When your customer orders, the product is sent to them, so you never have to buy or store inventory yourself.", // CONFIRM
    },
    {
      q: "How do I open my own shop?",
      a: "Choose Create your own shop at the top of this page. Enter your name and mobile number, name your shop, and you get your own shop link.",
    },
    {
      q: "What products can I sell?",
      a: "Products from the Smarttime catalogue across 101+ categories, including imported items, locally manufactured goods, branded items, home and kitchen appliances, automotive accessories, mobile accessories, watches, security cameras, fashion, and health and beauty.",
    },
    {
      q: "Do I need to buy stock first?",
      a: "No. With dropshipping you sell first and the order is fulfilled from the catalogue, so there is no upfront inventory to buy.", // CONFIRM
    },
    {
      q: "How much do I earn on a sale?",
      a: "Every product shows a selling price and a Company price. The difference is your profit, and it is shown on the product before you list it.",
    },
    {
      q: "How do customers pay, and how are orders delivered?",
      a: "Customers pay cash on delivery. Each order is sent by courier with a tracking ID, and its status moves from Pending to Courier to Delivered.", // CONFIRM other payment methods
    },
    {
      q: "Can I just shop on Smarttime?",
      a: "Yes. Anyone can browse the catalogue, search for products, add them to the cart and order with cash on delivery.",
    },
  ],

  cta: {
    title: ["Your shop.", "Your customers.", "Zero stock."],
    copy: "Open your Smarttime shop and start selling online.",
    primary: { label: "Create your own shop", href: SIGNUP },
    secondary: { label: "Browse the catalogue", href: ST },
    video: clip("cta", [2160, 1440, 1080], { portrait: true }),
  },
};

export type Site = typeof site;
