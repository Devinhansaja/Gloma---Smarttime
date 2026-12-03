# Deployment

The site is a standard **Next.js 16** app. Every page is statically rendered at build time, and no server-side backend is required.

## Before going live — required
1. **Domain:** set `NEXT_PUBLIC_SITE_URL=https://your-domain` (used for canonical, sitemap, robots, Open Graph and JSON-LD).
2. **Contact details:** fill `contact.email`, `phone`, `address` and `social` in `src/config/site.ts` with verified values (empty fields stay hidden).
3. **Contact form backend:** set `NEXT_PUBLIC_CONTACT_ENDPOINT` to a URL that accepts a JSON POST. Options:
   - **Formspree:** create a form and use `https://formspree.io/f/<id>`.
   - Basin, Getform, or your own serverless function (Vercel, Netlify or Cloudflare).
   - Payload sent: `{ name, email, company, interest, message, source }`.
   Until this is set, the form validates input and then clearly tells the visitor that the message was **not** sent. It never fakes a success.
4. **Approve** the draft copy marked in `site.ts` (About, Vision, Mission) and the legal pages `/privacy` and `/terms`.
5. **Approve or replace** the platform screenshots and the provisional logo (see `ASSET_LICENSES.md`).

## Build & run
```bash
npm install
npm run build
npm run start          # http://localhost:3000
```

## Hosting options
- **Vercel:** import the repository, set the two env vars, deploy.
- **Netlify / Cloudflare Pages:** framework preset "Next.js".
- **Any Node host:** `npm run build && npm run start` behind a reverse proxy, using Node 20 or newer.

Videos and posters get `Cache-Control: public, max-age=31536000, immutable` (see `next.config.ts`). If you replace a media file, give it a new filename.

## Media pipeline
Original motion is generated from the shader:
```bash
npm run dev                                   # in one terminal
node scripts/render-media.js posters          # posters + og-base
node scripts/render-media.js video hero landscape
node scripts/render-media.js video hero portrait
node scripts/render-media.js video horizon landscape
node scripts/render-media.js video horizon portrait
```
Requires ffmpeg (with libx264, libvpx-vp9 and libsvtav1) and a Chromium-based browser (`BROWSER_PATH`, defaulting to Brave).

To use licensed footage instead, encode it like this:
```bash
ffmpeg -i in.mov -vf scale=1920:-2 -c:v libx264 -crf 23 -preset slow -pix_fmt yuv420p -movflags +faststart -an hero-1080.mp4
ffmpeg -i in.mov -vf scale=1920:-2 -c:v libvpx-vp9 -b:v 0 -crf 36 -row-mt 1 -an hero-1080.webm
ffmpeg -i in.mov -vf scale=1920:-2 -c:v libsvtav1 -crf 38 -preset 6 -an hero-1080.av1.webm
ffmpeg -ss 0 -i in.mov -frames:v 1 -c:v libwebp -quality 78 hero.webp
```
Then update the paths in `site.ts` and add a row to `ASSET_LICENSES.md`.

## QA
```bash
node scripts/qa-shots.js http://localhost:3000 docs/screenshots 3840,1920,1440,1024,768,390,360
```
