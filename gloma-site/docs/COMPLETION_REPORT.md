# Completion report — Gloma International landing page

Status: **built and running locally. Not published.** Nothing is deployed until you say so.

Local preview: `npm run dev` → http://localhost:3000 (or `npm run build && npm start` for production).

## Delivered
- All 13 sections from the brief: preloader, nav, hero, manifesto, interactive 3D ecosystem, 4 solutions, platforms (Bizonline.lk, Smarttime.lk), innovation tunnel, Why Gloma, about, FAQ, final CTA with contact form, and footer. Also privacy and terms (drafts), sitemap, robots, JSON-LD and OG image.
- **Real, licensed footage** (at the client's request, no generated imagery). Seven Pexels clips, chosen against a Pinterest moodboard researched signed in, in the client's Brave browser. Each was trimmed, graded, made into a seamless loop and encoded as AV1/VP9/H.264. See `ASSET_LICENSES.md` and `DESIGN_RESEARCH.md`.
- The live WebGL "Gloma Core" remains only where it is functional: the manifesto and the clickable ecosystem map.
- All content is editable in `src/config/site.ts`.
- **Docs:** README, DEPLOYMENT, DESIGN_SYSTEM, DESIGN_RESEARCH, ASSET_LICENSES, PERFORMANCE, Lighthouse HTML reports (`docs/lighthouse/`), and QA screenshots at 3840/1920/1440/1024/768/390/360 (`docs/screenshots/`, 104 images).

## Verified
- No horizontal overflow and no console errors at every width. The mobile menu works with touch and keyboard.
- All 7 background videos load and play. Every media URL returns 200.
- Lighthouse, final build:
  - **Desktop:** 97 / 100 / 100 / 100
  - **Mobile:** 78 / 100 / 100 / 100 (best of 5 runs; range 71–78)
  - LCP 1.8 s mobile, 0.5 s desktop; CLS ≈ 0

## Not met / open items
- **Mobile performance is below the 90 target.** The causes and the structural fixes are in `PERFORMANCE.md`.
- **Pinterest-hosted videos and images are not used.** None of the pins reviewed carried a licence for a commercial site: they were paid VideoHive/YouWorkForThem items or uncredited reposts. Pinterest served as the moodboard; footage comes from the licensed originals on Pexels.
- **Contact form:** it needs `NEXT_PUBLIC_CONTACT_ENDPOINT` (for example Formspree). Until then it tells visitors that the message was not sent.
- **Content still needed:** official contact details, social links and logo (the mark is provisional). The About copy and the legal pages need review.
- **Approval needed:** use of the Bizonline/Smarttime screenshots, which show seller products and third-party brand names.
