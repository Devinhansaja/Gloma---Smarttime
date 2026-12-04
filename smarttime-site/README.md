# Smarttime.lk: landing page + store redesign

A cinematic front page for **Smarttime.lk**, a Sri Lankan marketplace and dropshipping platform. Its structure follows the reference https://fochant.lk; the content, branding and features are Smarttime's own. Built with Next.js 16, React 19, GSAP and high-resolution licensed footage (up to 4K).

Nothing links to the live smarttime.lk. Every call to action ("Create your own shop", "Shop now", "Sign in", the category tiles) opens the **redesigned store and seller pages** in this project. They run on sample data and send nothing anywhere.

## Run it
```bash
cd smarttime-site
npm install
npm run dev            # http://localhost:3100
npm run build && npm start   # production on :3100
```

## Page journey
1. **Floating pill nav**: About, Features, For sellers, Categories, How it works, FAQ, plus Sign in and Create your own shop
2. **Hero**: 4K warehouse footage, rotating headline ("Without the stock / warehouse / upfront cost / guesswork"), three pill CTAs
3. **About**: footage card + animated stats (101+ categories, 14 departments, 3 origins, 50+ products)
4. **Features**: six cards built from the store's real seller features (shop link, profit per product, sharing, cash on delivery and tracking, invoices and payouts)
5. **Built for sellers**: illustrative dashboard: selling price, Smart Price and profit, plus an order tracker (Pending, Courier, Delivered). Figures are labelled "Example".
6. **Categories**: 12 tiles linking to the new catalogue, filtered by category or origin (English + Sinhala)
7. **How dropshipping works**: four steps beside a sticky film frame that changes footage per step
8. **Solutions**: two panels, Dropshipping for sellers and Shopping for everyone
9. **Deals band**: "Catch big deals now"
10. **FAQ**: accordion with FAQPage JSON-LD
11. **Final CTA**: aerial footage
12. **Footer**: plus a WhatsApp button once a number is set

## Store + seller redesign ("Ledger" design)
A paper-and-ink look: hairline rules, monospaced figures, numbered products ("No. 001"), an index rail like a printed catalogue, tear-off profit stubs and receipt-style payouts.

| Page | What it shows |
|---|---|
| `/shop` | The Catalogue: category index, origin filter (imported, locally made, branded), sort (featured, deals, price, highest profit), search (`?q=`) |
| `/shop/[slug]` | Product page: hover zoom, stock, warranty, COD delivery, cart, Facebook/WhatsApp share, and the **Margin studio** price slider for sellers |
| Cart drawer, `/checkout` | Cash-on-delivery checkout with Sri Lankan mobile and district validation. The server re-prices the cart and places a real order in the database, then shows the customer's order page (`/orders/[key]`). Closed until Smarttime sets the delivery figures |
| `/signin`, `/create-shop` | Sign in and a 3-step shop sign-up with a shop link preview. Front-end only; nothing is sent or stored |
| `/seller` | Seller hub overview: profit ledger, weekly profit chart (hover, keyboard, table view), order pipeline, next payout, best earners |
| `/seller/orders` | Real orders: lists to confirm, in progress, dispatched, cancelled; order page with confirm, hold, cancel, money and history; `/seller/orders/new` for WhatsApp, Facebook and phone orders |
| `/seller/products` | My shop / Catalogue lists with Smart Price, selling price and profit bars; add or remove products |
| `/seller/payouts`, `/seller/shop` | Payout stub and history; shop link with copy and share |
| `/seller/invoice/[id]` | Printable invoice, watermarked SAMPLE |
| `/s/[handle]` | A seller's public shop at their own prices |

- **Shopper / Seller switch** in the store header: Seller view shows the Smart Price and profit on every product card.
- **Sample data** lives in `src/store/data.ts` (products, orders, payouts, seller). Customers are fictional, phone numbers are masked, and every seller page carries a "Sample data" banner.
- **State** (cart, seller's products, chosen prices) is kept in the browser's localStorage only.
- Product photos: Pexels, listed in `docs/ASSET_LICENSES.md`.
- QA: `node scripts/qa-store.js http://localhost:3100 docs/screenshots/store 1440,1024,768,390,360` captures every page, checks overflow and console errors, and runs add-to-cart, places one test order, and captures the seller's and supplier's order pages.
- Orders run on the platform database (see `docs/IMPLEMENTATION_STATUS.md`); couriers, payouts and real notifications are not connected yet.

## Edit content
Everything is in **`src/config/site.ts`**: text, stats, links, categories, FAQ, contact details and footage.
- Lines marked `// CONFIRM` describe how dropshipping works on Smarttime (no upfront stock, orders packed and sent to the customer). Confirm them before launch.
- `contact.phone`, `contact.whatsapp`, `contact.email`, `contact.address` and `social[].href` are empty because smarttime.lk does not publish them. Each appears on the page once filled in.

## Footage
- Sources: Pexels (free commercial licence). Details in `docs/ASSET_LICENSES.md`.
- Re-encode with `bash scripts/encode-footage.sh <folder of <pexelsId>.mp4>`. Then bump `V` in `site.ts`, because media is cached as immutable.
- Each clip has AV1 at 2160p (hero and CTA), 1440p and 1080p, plus H.264 at 1440p and 1080p. Hero and CTA also have a 1080×1920 portrait cut. The player picks the smallest file that is still sharp for the visitor's screen.
- Videos never load for reduced-motion or Save-Data visitors (poster only). They pause off-screen and have a pause button. On phones the hero video waits for the first interaction.

## Structure
```
src/app/            layout (fonts, SEO, JSON-LD), page, robots, sitemap, icon
  (store)/          shop, shop/[slug], checkout, orders/[key], track, s/[handle]
  (auth)/           signin, create-shop
  seller/           overview, orders, products, payouts, shop, invoice/[id]
src/store/          data.ts (sample data), state.tsx (cart + seller state)
src/components/store/, seller/   store and seller hub components
src/components/
  layout/           Nav, Footer
  sections/         Hero, About, Features, SellerTools, Categories, HowItWorks, Solutions, Deals, Faq, FinalCta
  ui/               BgVideo, Logo, Icons
  motion/           MotionProvider (GSAP ScrollTrigger)
src/hooks/          useBackgroundVideo (resolution + codec selection)
src/config/site.ts  ← all content
src/styles/         globals.css (landing design system), store.css (Ledger store + seller hub)
scripts/            encode-footage.sh, qa-shots.js, qa-store.js
docs/               ASSET_LICENSES, PERFORMANCE, screenshots/
```

## Deploy (not done: needs your go-ahead)
- Any Node 20+ host works (`npm run build && npm start`), or Vercel / Netlify with the default Next.js settings.
- `public/videos` is 120 MB. On Vercel/Netlify that is fine; for a cheaper or faster setup, move it to a CDN and change the paths in `clip()` in `src/config/site.ts`.
- The store and seller pages are a front-end preview. Connect them to the real store backend before pointing a domain at them.
- Set `site.url` in `src/config/site.ts` to the final domain (used by metadata, robots and sitemap).
- After deploy, re-run Lighthouse (see `docs/PERFORMANCE.md`).
