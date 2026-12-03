# Performance: Smarttime.lk landing page

Measured on 3 Dec 2026 against the **production build** (`npm run build && npm start`, http://localhost:3100) with Lighthouse in a separate headless Brave profile. Full reports: `docs/lighthouse/mobile.html` and `docs/lighthouse/desktop.html`.

| Run | Performance | Accessibility | Best practices | SEO | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|
| Mobile (Moto G-class, 4× CPU throttle, slow 4G) | **74–78** | **100** | **100** | **100** | 2.6–3.4 s | 0 | 690–750 ms |
| Desktop | **98–99** | **100** | **100** | **100** | 0.7 s | 0 | 60–120 ms |

Ranges cover the runs before and after the "Built for sellers" section was added. Localhost has no CDN or HTTP/2 push and Lighthouse varies by a few points per run. Re-measure on the real host after deployment.

## What changed during QA
| Problem found | Fix | Effect |
|---|---|---|
| Phones decoded the About video (2.4 MB AV1) during load, which caused a 5 s main-thread task under throttling | On phones every background video now waits for the first touch or scroll (the hero also starts after 6 s) | Mobile performance 52 → 78, TBT 7.2 s → 0.75 s |
| White text on brand blue #009ed5 was 3.06:1 | Primary buttons use #0077a3 (5.0:1) | Accessibility 93 → 100 |
| Logo link label did not match its visible text | Name now comes from the visible text | |
| Footer inline link relied on colour only | Underlined | |
| Category tiles overflowed at 768 px | Grids use `minmax(0, 1fr)`; 2 columns below 880 px | No horizontal overflow at any tested width |
| "Delivery" clip was 15–20 MB | Loop shortened to 7 s, CRF raised by 4 | 4.3–7.1 MB |

## Footage weight
Visitors download **one** rendition per clip, chosen by screen size and codec, and only when it is near the viewport:

| Visitor | Hero file | Typical first-view total |
|---|---|---|
| Phone (portrait) | `hero-portrait.av1.webm` 1.3 MB, after first touch | poster images only (~0.3 MB) until interaction |
| Laptop / 1080p | `hero-1080.av1.webm` 1.8 MB | ~4 MB with the About clip |
| 1440p | `hero-1440.av1.webm` 2.7 MB | |
| 4K (2160p) | `hero-2160.av1.webm` 5.0 MB | |
| Safari without AV1 | H.264 `.mp4` at the same height | roughly 2× the AV1 size |

The whole `public/videos` folder is 120 MB because it holds every rendition; no visitor downloads more than a fraction of it. Posters are 3.7 MB in total (1080p and 2160p WebP).

## Built-in rules
- No video for `prefers-reduced-motion` or Save-Data: posters only.
- Videos pause when off-screen and have a visible pause button.
- `/videos` and `/posters` are served with `Cache-Control: immutable`; bump `V` in `src/config/site.ts` after re-encoding.
- Hero posters are preloaded with `fetchpriority="high"`; LCP is the hero text, not the video.

## Remaining opportunities (not done)
- Most remaining mobile TBT is React hydration plus GSAP set-up (about 0.5 s of script). Splitting the motion code further would gain a few points.
- `mark.png` (19 KB) could be WebP/SVG. Original vector files would also improve sharpness.
- Host the videos on a CDN close to Sri Lanka (for example Cloudflare or Bunny with a Colombo or Singapore PoP).
