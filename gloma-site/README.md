# Gloma International — "The Gloma Core" landing page

A cinematic, single-page website for **Gloma International (Pvt) Ltd**, built with Next.js 16, React 19, GSAP and a hand-written WebGL raymarching shader. Background footage is real, commercially licensed Pexels video, curated from a Pinterest moodboard (see `docs/ASSET_LICENSES.md`). A live WebGL "Gloma Core" powers the manifesto and the interactive ecosystem map.

## Quick start
```bash
cd gloma-site
npm install
npm run dev        # http://localhost:3000
```
Production:
```bash
npm run build && npm run start
```
Requires Node 20+.

## Where to edit things
| What | File |
|---|---|
| **All content**: company info, nav, headlines, solutions, platforms, FAQ, contact, socials | `src/config/site.ts` |
| Colours, type scale, spacing (design tokens) | top of `src/styles/globals.css` |
| Section markup | `src/components/sections/*` |
| 3D scenes (the Gloma Core) | `src/components/three/coreShader.ts` |
| 3D stage, quality tiers, scroll → scene mapping | `src/components/three/CoreStage.tsx`, `src/lib/stage.ts` |
| Scroll choreography | `src/components/motion/MotionProvider.tsx` |
| SEO (metadata, JSON-LD, sitemap, robots) | `src/app/layout.tsx`, `src/app/sitemap.ts`, `src/app/robots.ts` |

A section's `data-scene="N"` attribute chooses which 3D chapter plays behind it (`-1` hides the stage). Only the manifesto (`1`) and ecosystem (`2`) use it now. Every other section uses footage via `SectionVideo`.

To swap footage, see `docs/DESIGN_RESEARCH.md` §6.

## Environment variables
| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | Production URL (canonical links, sitemap, OG) |
| `NEXT_PUBLIC_CONTACT_ENDPOINT` | URL the contact form POSTs JSON to (Formspree etc.). Without it, the form tells visitors the message was **not** sent. |

## Project structure
```
src/
  app/            layout, page, privacy, terms, sitemap, robots, icon, dev-only /render
  components/
    layout/       Nav, Preloader, Footer, LegalPage
    sections/     Hero, Manifesto, Ecosystem, Solutions, Platforms, Innovation, WhyGloma, About, Faq, FinalCta, ContactForm
    motion/       MotionProvider (GSAP + ScrollTrigger)
    three/        CoreStage (WebGL), coreShader (GLSL)
    ui/           Button, Logo, Icons
  config/site.ts  ← single source of content
  hooks/          useBackgroundVideo
  lib/            stage state, preload script
  styles/         globals.css (design system)
public/           videos/, posters/, images/platforms/, og.jpg
scripts/          encode-footage.sh (licensed clips → loops/posters), render-media.js (shader fallback stills), qa-shots.js (Brave screenshots)
docs/             DESIGN_RESEARCH, ASSET_LICENSES, DESIGN_SYSTEM, DEPLOYMENT, PERFORMANCE, screenshots/
```

## Docs
- [Design research](docs/DESIGN_RESEARCH.md): what was researched, including what could not be accessed
- [Asset licences](docs/ASSET_LICENSES.md): every shipped asset and its rights status
- [Design system](docs/DESIGN_SYSTEM.md)
- [Deployment](docs/DEPLOYMENT.md): including the go-live checklist
- [Performance report](docs/PERFORMANCE.md)
