/**
 * Visual QA for the store + seller redesign pages.
 *   node scripts/qa-store.js [baseUrl] [outDir] [widths]
 * Output: docs/screenshots/store/<width>-<name>.png, plus a report of
 * horizontal overflow and console errors per page.
 */
const { chromium } = require("playwright-core");
const path = require("path");
const fs = require("fs");

const BASE = process.argv[2] || "http://localhost:3100";
const OUT = path.resolve(process.argv[3] || path.join(__dirname, "..", "docs", "screenshots", "store"));
const BROWSER = process.env.BROWSER_PATH || "C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe";
const VIEWPORTS = { 1440: [1440, 900], 1024: [1024, 768], 768: [768, 1024], 390: [390, 844], 360: [360, 780] };
const only = process.argv[4] ? process.argv[4].split(",").map(Number) : [1440, 390];

// Pages visited while signed in as the test seller (public pages look the same signed in or out).
const PAGES = [
  ["shop", "/shop"],
  ["shop-filtered", "/shop?origin=local&sort=low"],
  ["shop-empty", "/shop?q=zzzz"],
  ["product", "/shop/earbuds"],
  ["checkout-empty", "/checkout"],
  ["signin", "/signin"],
  ["create-shop", "/create-shop"],
  ["forgot-password", "/forgot-password"],
  ["verify-email-sent", "/verify-email?sent=1&email=someone%40example.test"],
  ["storefront", "/s/test-shop"],
  ["storefront-product", "/s/test-shop/kettle"],
  ["seller", "/seller"],
  ["seller-orders", "/seller/orders"],
  ["seller-products", "/seller/products"],
  ["seller-discover", "/seller/products?tab=discover"],
  ["seller-payouts", "/seller/payouts"],
  ["seller-shop", "/seller/shop"],
  ["invoice", "/seller/invoice/ST-10482"],
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: BROWSER, headless: true });
  const report = [];
  for (const w of only) {
    const [vw, vh] = VIEWPORTS[w];
    const mobile = vw < 768;
    const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
    const page = await ctx.newPage();
    let errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    const check = async (name) => {
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      const wide = overflow > 0 ? await page.evaluate(() => [...document.querySelectorAll("body *")]
        .filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1)
        .slice(0, 5).map((el) => `${el.tagName.toLowerCase()}.${[...el.classList].join(".")}`)) : [];
      report.push({ w, name, overflow, wide: wide.join(" "), errors: errors.join(" | ").slice(0, 300) });
      errors = [];
    };
    // The seller hub needs a real session: sign in with the development test seller (see scripts/seed-dev.ts).
    await page.goto(BASE + "/signin", { waitUntil: "load" });
    await page.fill("#si-email", "seller@dev.smarttime.test");
    await page.fill("#si-pw", "Dev-seller-2026!");
    await page.getByRole("button", { name: /^sign in$/i }).click();
    await page.waitForURL(/\/seller$/, { timeout: 30000 });
    for (const [name, url] of PAGES) {
      await page.goto(BASE + url, { waitUntil: "load" });
      await page.waitForTimeout(700);
      await check(name);
      await page.screenshot({ path: path.join(OUT, `${w}-${name}.png`), fullPage: true, timeout: 120000 });
    }

    // Interactions: add to cart, open drawer
    await page.goto(BASE + "/shop/earbuds", { waitUntil: "load" });
    await page.waitForTimeout(500);
    await page.getByRole("button", { name: /add to cart/i }).first().click();
    await page.waitForTimeout(600);
    await check("cart-drawer");
    await page.screenshot({ path: path.join(OUT, `${w}-cart-drawer.png`) });

    // Checkout with an item: submit empty -> validation, then valid -> preview confirmation
    await page.goto(BASE + "/checkout", { waitUntil: "load" });
    await page.waitForTimeout(500);
    await page.getByRole("button", { name: /place order|confirm/i }).first().click();
    await page.waitForTimeout(400);
    await check("checkout-errors");
    await page.screenshot({ path: path.join(OUT, `${w}-checkout-errors.png`), fullPage: true });
    await page.fill("#co-name", "Test Customer").catch(() => {});
    await page.fill("#co-phone", "0700000000").catch(() => {});
    await page.fill("#co-address", "12 Sample Road").catch(() => {});
    await page.fill("#co-city", "Kandy").catch(() => {});
    await page.selectOption("#co-district", { label: "Kandy" }).catch(() => {});
    await page.getByRole("button", { name: /place order|confirm/i }).first().click();
    await page.waitForTimeout(500);
    await check("checkout-done");
    await page.screenshot({ path: path.join(OUT, `${w}-checkout-done.png`), fullPage: true });

    // Order dialog
    await page.goto(BASE + "/seller/orders", { waitUntil: "load" });
    await page.waitForTimeout(500);
    await page.locator(".d-ocard").first().click();
    await page.waitForTimeout(500);
    await check("order-dialog");
    await page.screenshot({ path: path.join(OUT, `${w}-order-dialog.png`) });

    // Create shop: step 1 validation (signed-out view)
    await ctx.clearCookies();
    await page.goto(BASE + "/create-shop", { waitUntil: "load" });
    await page.waitForTimeout(400);
    await page.getByRole("button", { name: /continue/i }).first().click();
    await page.waitForTimeout(300);
    await check("create-shop-errors");
    await page.screenshot({ path: path.join(OUT, `${w}-create-shop-errors.png`), fullPage: true });
    await ctx.close();
  }
  await browser.close();
  console.table(report);
})();
