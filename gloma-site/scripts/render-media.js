/**
 * Renders ORIGINAL motion assets from the Gloma Core shader (no third-party footage).
 *
 *   node scripts/render-media.js stills            -> scripts/frames/stills/scene-N.png (preview)
 *   node scripts/render-media.js posters           -> public/posters/*.webp
 *   node scripts/render-media.js video hero|horizon [landscape|portrait]
 *
 * Requires: the dev server on http://localhost:3000 (route /render is dev-only),
 * playwright-core, a Chromium-based browser (Brave by default, set BROWSER_PATH),
 * and ffmpeg on PATH.
 */
const { chromium } = require("playwright-core");
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const BASE = process.env.RENDER_BASE || "http://localhost:3000";
const BROWSER = process.env.BROWSER_PATH || "C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe";
const ROOT = path.resolve(__dirname, "..");
const FRAMES = path.join(__dirname, "frames");
const FPS = 30;
const LOOP = 12; // seconds; every animation in scenes 0 and 9 is periodic over this length

const SIZES = { landscape: [1920, 1080], portrait: [720, 1280], poster: [1600, 900], still: [960, 540] };
const SCENES = { hero: 0, horizon: 9 };

async function open(w, h, ss) {
  const browser = await chromium.launch({
    executablePath: BROWSER,
    headless: true,
    args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"],
  });
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.goto(`${BASE}/render?w=${w}&h=${h}&ss=${ss}`, { waitUntil: "load" });
  await page.waitForSelector("body[data-ready='1']", { timeout: 60000, state: "attached" });
  const gpu = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl");
    const d = gl && gl.getExtension("WEBGL_debug_renderer_info");
    return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : "unknown";
  });
  console.log("renderer:", gpu);
  return { browser, page };
}

async function shot(page, o, file) {
  await page.evaluate((o) => window.__renderFrame(o), o);
  await page.locator("#render").screenshot({ path: file, type: "png" });
}

const ff = (args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { stdio: "inherit" });

async function stills() {
  const [w, h] = SIZES.still;
  const dir = path.join(FRAMES, "stills");
  fs.mkdirSync(dir, { recursive: true });
  const { browser, page } = await open(w, h, 1);
  const only = process.argv[3] ? process.argv[3].split(",").map(Number) : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  for (const s of only) {
    const t0 = Date.now();
    await shot(page, { scene: s, time: 6.3, phase: 0.31, local: s === 1 ? 0.7 : 0.5 }, path.join(dir, `scene-${s}.png`));
    console.log("scene", s, Date.now() - t0, "ms");
  }
  await browser.close();
}

async function posters() {
  const out = path.join(ROOT, "public", "posters");
  fs.mkdirSync(out, { recursive: true });
  const tmp = path.join(FRAMES, "posters");
  fs.mkdirSync(tmp, { recursive: true });
  const jobs = [];
  for (let s = 1; s <= 8; s++) jobs.push({ name: `scene-${s}`, size: SIZES.poster, o: { scene: s, time: 6.3, phase: 0.31, local: s === 1 ? 0.75 : 0.5 } });
  jobs.push({ name: "hero", size: SIZES.landscape, o: { scene: 0, time: 0, phase: 0, local: 0 } });
  jobs.push({ name: "hero-portrait", size: SIZES.portrait, o: { scene: 0, time: 0, phase: 0, local: 0 } });
  jobs.push({ name: "horizon", size: SIZES.landscape, o: { scene: 9, time: 0, phase: 0, local: 0.7 } });
  jobs.push({ name: "horizon-portrait", size: SIZES.portrait, o: { scene: 9, time: 0, phase: 0, local: 0.7 } });
  for (const j of jobs) {
    const { browser, page } = await open(j.size[0], j.size[1], 1.5);
    const png = path.join(tmp, j.name + ".png");
    await shot(page, j.o, png);
    await browser.close();
    ff(["-i", png, "-c:v", "libwebp", "-quality", "78", path.join(out, j.name + ".webp")]);
    if (j.name === "hero") ff(["-i", png, "-vf", "scale=1200:-1,crop=1200:630", "-q:v", "3", path.join(ROOT, "public", "og-base.jpg")]);
    console.log("poster", j.name);
  }
}

async function video(kind, orient) {
  const [w, h] = SIZES[orient];
  const scene = SCENES[kind];
  const dir = path.join(FRAMES, `${kind}-${orient}`);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const { browser, page } = await open(w, h, orient === "portrait" ? 1.5 : 1.25);
  const total = LOOP * FPS;
  const t0 = Date.now();
  for (let i = 0; i < total; i++) {
    const phase = i / total;
    await shot(page, { scene, time: phase * LOOP, phase, local: kind === "horizon" ? 0.55 + 0.25 * Math.sin(phase * Math.PI * 2) : 0 }, path.join(dir, `f${String(i).padStart(4, "0")}.png`));
    if (i % 30 === 0) console.log(`${kind}-${orient} ${i}/${total} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  await browser.close();
  const name = orient === "landscape" ? `${kind}-1080` : `${kind}-portrait`;
  const out = path.join(ROOT, "public", "videos");
  fs.mkdirSync(out, { recursive: true });
  const input = ["-framerate", String(FPS), "-i", path.join(dir, "f%04d.png")];
  ff([...input, "-c:v", "libx264", "-preset", "slow", "-crf", orient === "landscape" ? "23" : "24", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", path.join(out, name + ".mp4")]);
  ff([...input, "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", orient === "landscape" ? "36" : "37", "-row-mt", "1", "-deadline", "good", "-cpu-used", "2", "-pix_fmt", "yuv420p", "-an", path.join(out, name + ".webm")]);
  if (orient === "landscape" && kind === "hero") {
    ff([...input, "-c:v", "libsvtav1", "-crf", "38", "-preset", "6", "-pix_fmt", "yuv420p", "-an", path.join(out, name + ".av1.webm")]);
  }
  console.log("encoded", name);
}

(async () => {
  const mode = process.argv[2];
  if (mode === "stills") await stills();
  else if (mode === "posters") await posters();
  else if (mode === "video") await video(process.argv[3], process.argv[4] || "landscape");
  else console.log("usage: stills | posters | video hero|horizon [landscape|portrait]");
})();
