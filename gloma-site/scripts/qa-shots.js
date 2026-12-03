/**
 * Visual QA: captures the rendered site in Brave at several viewports.
 *   node scripts/qa-shots.js [baseUrl] [outDir] [widths]
 * Output: docs/screenshots/<width>-<name>.png
 */
const { chromium } = require("playwright-core");
const path = require("path");
const fs = require("fs");

const BASE = process.argv[2] || "http://localhost:3000";
const OUT = path.resolve(process.argv[3] || path.join(__dirname, "..", "docs", "screenshots"));
const BROWSER = process.env.BROWSER_PATH || "C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe";
const VIEWPORTS = {
  3840: [3840, 2160], 1920: [1920, 1080], 1440: [1440, 900], 1024: [1024, 768], 768: [768, 1024], 390: [390, 844], 360: [360, 780],
};
const only = process.argv[4] ? process.argv[4].split(",").map(Number) : [1440, 390];

const SECTIONS = [
  ["hero", "#top", 0],
  ["manifesto", "#manifesto", 0.55],
  ["ecosystem", "#ecosystem", 0.35],
  ["solution-ai", "#solution-ai", 0.25],
  ["solution-commerce", "#solution-commerce", 0.25],
  ["solution-systems", "#solution-systems", 0.25],
  ["solution-marketing", "#solution-marketing", 0.25],
  ["platforms", "#platforms", 0.12],
  ["innovation", "#innovation", 0.45],
  ["why", "#why", 0.35],
  ["about", "#about", 0.05],
  ["faq", "#faq", 0.05],
  ["final-cta", "#contact", 0],
  ["contact-form", "#contact-form", 0],
  ["footer", ".footer", 0],
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: BROWSER, headless: true, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
  for (const w of only) {
    const [vw, vh] = VIEWPORTS[w];
    const mobile = vw < 768;
    const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto(BASE, { waitUntil: "load" });
    await page.waitForFunction(() => !document.documentElement.dataset.preload, null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(2500);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    for (const [name, sel, frac] of SECTIONS) {
      await page.evaluate(([sel, frac]) => {
        const el = document.querySelector(sel);
        if (!el) return;
        const top = el.getBoundingClientRect().top + window.scrollY;
        const extra = Math.max(0, el.offsetHeight - window.innerHeight) * frac;
        document.documentElement.style.scrollBehavior = "auto";
        window.scrollTo(0, top + extra);
      }, [sel, frac]);
      await page.waitForTimeout(1800);
      await page.screenshot({ path: path.join(OUT, `${w}-${name}.png`), timeout: 120000 });
    }
    // menu (mobile/tablet)
    if (vw <= 1100) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(1500);
      const hit = await page.evaluate(() => { const b = document.querySelector(".nav__toggle").getBoundingClientRect(); const e = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return e && (e.className + "|" + JSON.stringify(b)); });
      console.log("toggle hit:", hit);
      if (mobile) await page.tap(".nav__toggle"); else await page.click(".nav__toggle");
      await page.waitForTimeout(1200);
      await page.screenshot({ path: path.join(OUT, `${w}-menu.png`) });
    }
    const tier = await page.evaluate(() => document.querySelector(".stage")?.className);
    console.log(`${w}px  overflowX=${overflow}px  stage=${tier}  errors=${errors.length ? errors.join(" | ") : "none"}`);
    await ctx.close();
  }
  await browser.close();
})();
