# Design Research — Gloma International landing page

Research date: 3 December 2026. Browser: **Brave** (installed at `C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe`), driven headlessly through Playwright with a **separate, throwaway automation profile**. The user's own Brave profile, passwords, cookies and settings were not touched.

## 1. What was actually researched (honest log)

| Source | Result | What was observed |
|---|---|---|
| https://fochant.lk/ (primary reference) | Loaded | Structure, copy hierarchy, fonts, navigation, sections. Hero background is a **Vimeo embed**; in the automated browser it showed a "couldn't verify the security of your connection" block, so the video itself could not be reviewed. |
| https://www.bizonline.lk/ | Loaded | Gloma platform. Live screenshot captured; contact and "About" text read from footer. |
| https://smarttime.lk/index.php (URL confirmed by the user) | Loaded | Gloma platform. Live screenshot captured; categories and tagline read. No contact details published on the page. |
| https://www.awwwards.com/websites/sites_of_the_day/ | Loaded | Current Sites of the Day listing (first ~15 entries, thumbnails only). |
| https://dribbble.com/search/futuristic-website | Loaded | ~20 "futuristic website" shots (thumbnails and titles). |
| https://godly.website/ | Loaded | Mostly navigation; little gallery content rendered in the automated session. |
| https://www.pinterest.com/ (search "futuristic website design 2035") | **Blocked by login wall** | Pinterest requires sign-in to show search results. I did not sign in on your behalf. **No Pinterest moodboard research was completed.** |
| **Pinterest, signed in, in the user's own Brave browser** (follow-up session, at the user's request) | Loaded | Searched "futuristic technology abstract cinematic" (videos) and 10 further queries aimed at free-library footage (pexels, pixabay, coverr, "free stock" + technology/AI/city/data). Reviewed 25 video pins in depth and the outbound links of 28 linked pins. Sources: **videohive.net** (paid, per-project licence), **youworkforthem.com** (paid), Instagram reposts, or no source at all. **0 of 28** linked to a free-licence library. Pinterest was therefore used as the **moodboard**: dark obsidian grounds, silver light-trail waves, neural fibre bursts, night-city aerials, wireframe terrain, data tunnels. Matching footage was then found at the licensed original source (Pexels). |
| **Pexels, in the user's own Brave browser** | Loaded | Searched for the moodboard motifs (abstract technology, neural network, data wave, wireframe, night city aerial, data tunnel). Shortlisted 18 clips, downloaded 640×360 previews, compared them on a contact sheet against the palette (#050608 / #315CFF / #00E5FF / silver), and chose 7 clips (see §5).
| https://www.behance.net/ | **Failed** (HTTP response error to automated browser) | Not reviewed. |
| https://www.lapa.ninja/ | **Blocked** (Cloudflare bot challenge) | Not reviewed — bot challenges are never bypassed. |
| https://www.pexels.com/videos/ | **Blocked** (Cloudflare challenge) | Not reviewed. |
| https://pixabay.com/videos/ | **Blocked** (Cloudflare challenge) | Not reviewed. |
| https://mixkit.co/ | Loaded | 5 searches (abstract-technology, network, particles, futuristic-city, data); 11 clips downloaded at 720p for evaluation; licence checked per clip (see §5). |

**Originally not met (first session):** "analyse at least 15 high-quality design references and 10 motion references". Fewer than 15 references could be studied in any depth: the gallery pages gave thumbnails, and Pinterest, Behance, Lapa, Pexels and Pixabay were not reachable without signing in or getting past bot protection. The motion study covered 11 Mixkit clips. To complete the moodboard, sign in to Pinterest yourself and share boards. Unlocked Pexels or Pixabay results can also be added later through the config and the asset workflow (§6).

## 2. Reference site — fochant.lk (structure only)

- **Hero:** full-bleed background video via a Vimeo iframe, with a large two-weight headline ("Stop searching for customers / Make them [rotating word]") and three pill CTAs.
- **Navigation:** logo on the left; About, Features, Solutions and Contact on the right; a duplicated mobile list. Mostly anchor links on one page.
- **Typography:** Plus Jakarta Sans throughout, with weight contrast (light and bold).
- **Content hierarchy:** Hero → About (with counters animated from 0) → "Why choose" (6 identical feature cards) → Solutions (2 product blocks with bullet lists and CTAs) → FAQ accordion → footer, plus a floating WhatsApp button.
- **Scroll behaviour:** native scroll, simple reveal-on-scroll, counters.
- **Performance notes:** jQuery-era script stack, GA4, Vimeo player API, Cloudflare beacon. A third-party video iframe is a fragile LCP element and can be blocked by networks, as happened here.
- **What we took:** only the *journey* (hero → story → offering → proof → FAQ → contact).
- **What we deliberately did differently:**
  - No identical feature cards.
  - No third-party video iframe: the videos are self-hosted, original and come with posters.
  - No fake counters. Fochant shows "0" for its counters when JavaScript is slow, and we use no unverified numbers at all.
  - Each section has its own composition.

## 3. Design observations from accessible galleries

From the Awwwards Sites-of-the-Day list and the Dribbble "futuristic website" results, both observed as thumbnails:

1. **Oversized condensed or grotesque display type**, often cropped or masked. Examples: the Dribbble shots "Futuristic Samurai Website Design" (Nixtio) and "Build the Future" robot concept.
2. **One hero object** (product, figure or device) on a dark field with a single accent colour. Examples: "NIO — Luxury Futuristic EV", "NEXA 03 — Humanoid Robot".
3. **Editorial grids with hairline rules**, small uppercase labels and index numbers. This runs through the Awwwards SOTD studio sites (Studio Freight, widelab.co and others).
4. **Monochrome palette plus one electric accent** reads as premium. Multi-colour gradients read as template work.
5. **Recurring weak patterns to avoid:** glowing blobs, glassmorphism cards in a 3×2 grid, purple-pink gradients, stock photos of people at laptops.

These are generic, widely shared visual conventions. No layout, asset or identity was copied.

## 4. Selected creative direction — "THE GLOMA CORE"

**Concept:** "The future is already here." A single original metallic object, the *Gloma Core*, is the protagonist of the whole page. It is rendered live as a procedural raymarched WebGL scene and changes state as the visitor scrolls:

| Chapter | Core state | Meaning |
|---|---|---|
| Hero | flowing chrome architecture with travelling light seams (pre-rendered video) | the environment Gloma builds |
| Manifesto | geometric octahedron → liquid metal, encircled by energy rings | "Technology is … the architecture of tomorrow" |
| Ecosystem | the core with six orbiting nodes connected by light | Gloma's six disciplines (real, interactive 3D nodes) |
| AI | neural gyroid lattice around a cyan nucleus | intelligence |
| Commerce | goods flowing along lit rails | automated commerce and logistics |
| Systems | interlocking process rings carrying data packets | connected business systems |
| Marketing | broadcast pulses from a chrome sphere | reach and attention |
| Innovation | a reflective portal tunnel flown through by scroll | "Enter the next era" |
| About / FAQ | the core at rest, dimmed | calm reading |
| Final CTA | monolith city and a rising horizon light (pre-rendered video) | "The next move is yours" |

- **Typography:** Space Grotesk (display) and Inter (text), both open-source (SIL OFL). Uppercase tight display for statements; small tracked labels for "instrumentation".
- **Colour:** obsidian dominant, platinum type, electric blue for interaction, cyan reserved for signals (dots, active states, light seams).
- **Motion ideas used:**
  - masked line reveals
  - word-by-word manifesto lighting tied to scroll
  - a horizontal principles track
  - magnetic CTAs
  - a cursor-following light
  - a scroll-driven camera through the tunnel
  - camera parallax in the hero

## 5. Video concepts and licensing outcome

**First pass:** 11 Mixkit clips were evaluated. Every clip page said "Mixkit Restricted License, 720p for personal use only", so all were rejected and deleted. Motion was rendered from an original shader instead.

**Second pass (current), at the client's request to use real footage found through Pinterest:** Pinterest pins can't be used directly. They are reposts with no licence, or link to paid marketplaces. So each Pinterest motif was matched to a **Pexels** original, which is free for commercial use (Pexels License).

| Concept | Pinterest motif | Chosen clip (Pexels ID · author) | Treatment |
|---|---|---|---|
| Hero | silver light-trail data waves on black | 34645139 · Chandresh Uike | 14 s seamless loop, cool grade, landscape 1080p (AV1/VP9/H.264) + 720×1280 portrait cut |
| AI Automation | neural fibre / neuron burst | 40055307 · Nicola Narracci | hue-shifted from amber to brand blue, 8 s loop, 720p |
| Digital Commerce | night-city neon aerial | 33646557 · K | slight desaturation, 10 s loop, 720p |
| Business Systems / Automation | blue wireframe terrain | 27980029 · Nicola Narracci | 8 s loop, 720p |
| Digital Marketing | sculptural chrome geometry | 38711532 · Graham Thorne | darkened, cool grade, 12 s loop, 720p |
| Innovation tunnel | data tunnel | 30064791 · Pachon in Motion | graded cyan, 12 s loop, 720p |
| Final CTA | city lights from above at night | 11016395 · Altaf Shah | 14 s loop, 1080p + portrait cut |

Rejected at this stage: Pexels 32386624 (robot fulfilment centre), because a third-party company's logo is clearly readable. Also rejected: flat illustration and over-bright clips that don't fit the obsidian palette.

The live WebGL "Gloma Core" now appears only in the manifesto and the **interactive** ecosystem map, where it works as an interface rather than an image. It is easy to remove (see README).

## 6. How to swap in licensed footage later

1. Download a clip you have a commercial licence for (for example a Pexels or Pixabay download under its licence, or a paid Envato or Artgrid licence).
2. Save it as `<folder>/<pexelsId>.mp4`, add a `loop …` line to `scripts/encode-footage.sh` and run `bash scripts/encode-footage.sh <folder>` (seamless loop + all codecs + poster).
3. Point `src/config/site.ts` at it (`hero.video`, `finalCta.video`, `solutions[n].video` via `clip("name")`, `innovation.video`).
4. Add a row to `docs/ASSET_LICENSES.md`.
