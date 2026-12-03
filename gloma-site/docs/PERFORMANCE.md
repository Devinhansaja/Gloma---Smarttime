# Performance report

Measured on 3 December 2026 against the **production build** (`npm run build && next start`) on localhost. Measured with Lighthouse 12, run through Brave (Chromium 158) with a throwaway profile. Full HTML reports are in [`docs/lighthouse/`](lighthouse/).

These are local lab numbers. Real hosting adds network latency but also a CDN, HTTP/2+ and compression. Re-run Lighthouse or PageSpeed Insights on the live URL after deploying.

## Results (final build)

| Run | Performance | Accessibility | Best practices | SEO | LCP | CLS | TBT | FCP | Speed Index |
|---|---|---|---|---|---|---|---|---|---|
| **Desktop** | **97** | **100** | **100** | **100** | 0.5 s | 0.001 | 40 ms | 0.3 s | 1.7 s |
| **Mobile** (Moto G-class emulation, 4× CPU slowdown, slow 4G) | **78** | **100** | **100** | **100** | 1.8 s | 0 | 800 ms | 1.4 s | 4.3 s |

Mobile performance varies between runs: five runs on the same build scored 71–78, and TBT ranged from 800 to 1,450 ms.

### Against the brief's targets

| Target | Desktop | Mobile |
|---|---|---|
| LCP < 2.5 s | ✅ 0.5 s | ✅ 1.8 s |
| CLS < 0.1 | ✅ 0.001 | ✅ 0 |
| Performance ≥ 90 | ✅ 97 | ❌ **78** (best run). Not met, see below |
| Accessibility ≥ 95 | ✅ 100 | ✅ 100 |
| SEO ≥ 95 | ✅ 100 | ✅ 100 |

## What was optimised in this pass

| Change | Effect (mobile) |
|---|---|
| 3D shader is compiled lazily, only when a visitor first reaches a 3D chapter | Removed ~0.8 s of start-up work |
| Stage reads section positions only after scroll/resize, not every frame | Removed per-frame forced layout |
| Below-the-fold GSAP setup runs in `requestIdleCallback` | Shorter hydration-time long tasks |
| On phones/touch, the hero video starts on first interaction (or after 6 s); the poster is a frame of the same clip | TBT −500 ms in an A/B run with video blocked |
| Manifesto "dim" words start at 48% opacity | Fixed the only colour-contrast failure, so accessibility went 96 → 100 |
| Preloader minimum shortened to 450 ms, hard cap 1.4 s | Slightly better Speed Index |
| Per-clip encoding: busy clips at higher CRF/960p; WebM dropped where it was larger than MP4 | Smaller video payloads |
| Media URLs carry `?v=` (immutable cache headers) | Returning visitors never see stale footage |

Tried and **reverted**: `content-visibility: auto` on the deep sections. No measurable gain.

## Why mobile is below 90, and what would fix it

The remaining mobile cost (~2 s style/layout, ~2 s script under 4× throttling) comes from:
1. **Hydrating a long single page** where most sections are client components (React DOM: ~0.7 s).
2. **GSAP + ScrollTrigger** set-up and refresh across ~60 triggers (~0.4 s script, plus the style recalculation it causes).
3. **Initial style/layout of an 873-element page** with large display type, gradients and blur filters.

Next steps, roughly in order of payoff:
- Turn static sections (About, FAQ, Platforms, Why) into server components and hydrate only their interactive parts.
- Load GSAP with a dynamic `import()` after first paint, and use CSS scroll-driven animations for the simple reveals.
- Collapse the Why track and capability rails to reduce DOM size.
- On phones, use the poster-only stage (no WebGL) for the manifesto.

These are structural changes, deliberately left out of this pass.

## Media weight

| Asset | Shipped to | Size |
|---|---|---|
| Hero AV1 1080p (Chrome/Edge/Firefox) | desktop | 2.3 MB |
| Hero VP9 / H.264 1080p | desktop fallback | 3.6 / 3.7 MB |
| Hero H.264 portrait 720×1280 | phones (after interaction) | 1.4 MB |
| Section loops (720p/960p) | only when the section is near the viewport | 0.7–2.3 MB each |
| Hero poster (LCP image) | everyone | 25 KB portrait / 55 KB landscape |

Videos never load for `prefers-reduced-motion` or Save-Data visitors. They pause when off-screen, and every one has a visible pause control.
