# Gloma Design System

All tokens live at the top of `src/styles/globals.css` (`:root`). Content lives in `src/config/site.ts`.

## Brand kit status
No official Gloma brand kit was found in the project folder, so the brief's palette was used as the starting direction. The logo mark (a "G" drawn as an orbit with one connected node, echoing the Gloma Core) is **provisional and original**. Replace `src/components/ui/Logo.tsx` and `src/app/icon.svg` when the official logo is available.

## Colour
| Token | Value | Use |
|---|---|---|
| `--c-obsidian` | #050608 | Page base (dominant ~80%) |
| `--c-navy` | #101828 | Panels, depth gradients |
| `--c-blue` | #315CFF | Interaction: button fills on hover, key light in 3D |
| `--c-cyan` | #00E5FF | Signals only: status dots, active nodes, light seams, focus ring |
| `--c-platinum` | #DDE5EF | Body text and chrome tint |
| `--c-white` | #FFFFFF | Headlines, primary button |
| `--c-ink-2` | #9AA6B8 | Secondary text, 7.9:1 on obsidian |
| `--c-ink-3` | #8592A6 | Labels, 6.2:1 on obsidian |
| `--c-line` / `--c-line-strong` | platinum at 12% / 26% | Hairline architectural grid |

Rules: no multi-colour gradients except the single white→blue→cyan headline accent. Cyan never fills large areas.

## Typography
- **Display:** Space Grotesk 400–700. Tracking `-0.045em` to `-0.06em` at large sizes; uppercase for statements (hero, innovation, final CTA, editorial marketing).
- **Text:** Inter. Body 16px base, 1.6 line height.
- **Labels:** Space Grotesk 12px, uppercase, `0.18em` tracking, often with a 6px cyan "signal" square.
- **Fluid scale:** `--fs-hero`, `--fs-mega`, `--fs-h2`, `--fs-h3`, `--fs-lead` (all `clamp()`). The root font size also scales on 2560px+ and 4K displays (`html { font-size: clamp(16px, 0.3vw + 11px, 23px) }`), so the whole interface scales up instead of floating in empty space.

## Layout
- Shell: `max-width: 112rem`, gutter `clamp(1.25rem, 4vw, 4.5rem)`.
- Asymmetric splits (7/5, 1/2.2, 1/1.6), full-bleed chapters, sticky "camera" sections for the manifesto, ecosystem, innovation and the horizontal principles track.
- Hairline rules and index numbers (`01 / 06`) stand in for cards. **No rounded card grids.** Corner radius is 2px everywhere.

## Components
- **Button** (`.btn--primary`, `.btn--ghost`, `.btn--xl`): label plus a square icon cell, a fill that wipes up from below on hover, and magnetic movement (`[data-magnetic]`).
- **Eyebrow:** signal dot plus tracked label.
- **Mask reveal:** `.mask > span` with masked line and word reveals (`[data-split]`, `[data-line]`).
- **Media toggle:** pause/play control for any looping motion over 5 seconds (WCAG 2.2.2).

## Motion principles
1. Motion tells the story: every chapter changes the same object.
2. Native scrolling only. Sticky sections never trap the visitor, and every section can be scrolled past at normal speed.
3. Easing: `expo.out` for reveals, `power3.out` for UI, linear scrubbing for scroll-linked camera moves.
4. `prefers-reduced-motion`: the WebGL stage is replaced by still posters, videos aren't loaded, sticky sequences become normal flowing layouts, and all content is visible.
5. Expensive work pauses when it's not visible: the stage stops drawing over the hero and footer and when the tab is hidden, and videos pause off-screen.

## 3D stage tiers
| Tier | When | Render |
|---|---|---|
| high | desktop with a fine pointer, >4 CPU threads, hardware WebGL | 0.8× resolution, 110 steps, one reflection bounce |
| low | touch devices, <900px wide, ≤4 threads | 0.5× resolution, 64 steps, no reflections |
| fallback | reduced motion, Save-Data, no WebGL, software GL, or adaptive downgrade | static poster per chapter |

Adaptive quality: if the average frame time stays above 24 ms, quality steps down (resolution → reflections → steps → poster fallback).
