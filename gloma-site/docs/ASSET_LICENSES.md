# Asset Licences — production assets

Every file shipped in `public/` and every font is listed here. Nothing is hotlinked; all assets are served locally.

## Motion & imagery

| File(s) | Description | Origin | Licence / rights | Status |
|---|---|---|---|---|
| `public/videos/hero-1080.(av1.webm\|webm\|mp4)`, `hero-portrait.*`, `public/posters/hero*.webp` | Hero: silver data-stream wave | **Pexels video 34645139** by Chandresh Uike: https://www.pexels.com/video/34645139/ | Pexels License | ✅ cleared |
| `public/videos/horizon-1080.*`, `horizon-portrait.*`, `public/posters/horizon*.webp` | Final CTA: aerial city at night | **Pexels video 11016395** by Altaf Shah: https://www.pexels.com/video/11016395/ | Pexels License | ✅ cleared |
| `public/videos/sol-ai.*`, `public/posters/sol-ai.webp` | AI Automation: neural fibre burst (hue-shifted to the brand blue) | **Pexels video 40055307** by Nicola Narracci: https://www.pexels.com/video/40055307/ | Pexels License (modification allowed) | ✅ cleared |
| `public/videos/sol-commerce.*`, `public/posters/sol-commerce.webp` | Digital Commerce: neon city district from above | **Pexels video 33646557** by K: https://www.pexels.com/video/33646557/ | Pexels License | ✅ cleared; no readable third-party logos in the frame |
| `public/videos/sol-systems.*`, `public/posters/sol-systems.webp` | Business Systems: blue wireframe terrain | **Pexels video 27980029** by Nicola Narracci: https://www.pexels.com/video/27980029/ | Pexels License | ✅ cleared |
| `public/videos/sol-marketing.*`, `public/posters/sol-marketing.webp` | Digital Marketing: sculptural metallic blocks (darkened) | **Pexels video 38711532** by Graham Thorne: https://www.pexels.com/video/38711532/ | Pexels License | ✅ cleared |
| `public/videos/innovation.*`, `public/posters/innovation.webp` | Innovation: data tunnel (graded cyan) | **Pexels video 30064791** by Pachon in Motion: https://www.pexels.com/video/30064791/ | Pexels License | ✅ cleared |
| `public/posters/scene-1.webp`, `scene-2.webp` | Low-power fallback stills for the live 3D "Gloma Core" (manifesto and ecosystem only) | **Original**, rendered from this project's shader | Owned by the commissioning company | ✅ cleared |
| `public/og.jpg` | Social sharing image, 1200×630 | Screenshot of this website's own hero, including a frame of Pexels video 34645139 (see the hero row) | Own design + Pexels License for the footage frame | ✅ cleared |
| `public/images/platforms/bizonline.webp` | Screenshot of the live Bizonline.lk home page (captured 3 Dec 2026) | Gloma-operated platform | Gloma's own platform. ⚠️ It shows **seller product photos and third-party brand names** (such as phone brands) listed on the marketplace. | ⚠️ **Needs approval**: confirm you are happy to display it, or replace it with a curated screenshot |
| `public/images/platforms/smarttime.webp` | Screenshot of the live Smarttime.lk home page (captured 3 Dec 2026) | Gloma-operated platform | Same note as above | ⚠️ **Needs approval** |
| `src/app/icon.svg`, logo mark in `src/components/ui/Logo.tsx` | "G" orbit-and-node mark | **Original, provisional** | Created for this project | ⚠️ **Provisional**: replace with the official Gloma logo when available |

### Pexels License, summary (checked 3 Dec 2026: https://www.pexels.com/license/)
- Free to use, including commercially. Attribution not required, but credited here and in the footer credits is good practice.
- Modification is allowed. Clips were trimmed, colour-graded, made to loop seamlessly and re-encoded by `scripts/encode-footage.sh`.
- Not allowed: selling unaltered copies, redistributing them as stock, implying endorsement by people or brands shown, or using them in an offensive way. No identifiable people appear in the chosen clips. A candidate clip showing a third-party company's logo (Pexels 32386624) was **rejected** for that reason.
- Source files were downloaded at 1920×1080 directly from Pexels; nothing is hotlinked.

## Fonts

| Font | Source | Licence |
|---|---|---|
| Space Grotesk | Google Fonts, self-hosted at build time by `next/font` | SIL Open Font License 1.1 |
| Inter | Google Fonts, self-hosted at build time by `next/font` | SIL Open Font License 1.1 |

## Libraries (runtime)

| Package | Licence |
|---|---|
| next, react, react-dom | MIT |
| gsap (incl. ScrollTrigger) | GSAP "no charge" Standard License, free for commercial use since GSAP 3.13 |

## Evaluated and rejected (not shipped)

| Asset | Source | Reason |
|---|---|---|
| Mixkit clips 31497, 31510, 31771, 14142, 31590, 23282, 31536, 31534, 32945, 19653, 26778 | mixkit.co | Clip pages state **"Mixkit Restricted License — 720p version for personal use only"**. Not cleared for a commercial website. Evaluation copies deleted. |
| Pexels 32386624 (robot fulfilment centre) | pexels.com | Visible third-party company logo and name; risk of implied endorsement |
| Original shader-rendered hero, horizon and scene 3–8 media | this project | Replaced by real licensed footage at the client's request ("don't generate images") |
| Pinterest pins (videos and images) | pinterest.com | Reviewed signed-in, in the client's own browser, as a moodboard. Pins showing technology footage came from VideoHive (paid, per-licence), YouWorkForThem (paid), Instagram reposts or had no source. **None carried a licence for this website**, so no Pinterest-hosted media is used or hotlinked. Pinterest is inspiration only. |
