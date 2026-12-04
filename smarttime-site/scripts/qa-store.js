/**
 * Visual QA for the store, seller and supplier pages. Places one real test order on the development database
 * (cash on delivery, test customer) so the order pages have something to show.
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
  ["track", "/track"],
  ["signin", "/signin"],
  ["create-shop", "/create-shop"],
  ["forgot-password", "/forgot-password"],
  ["verify-email-sent", "/verify-email?sent=1&email=someone%40example.test"],
  ["storefront", "/s/test-shop"],
  ["storefront-product", "/s/test-shop/kettle"],
  ["seller", "/seller"],
  ["seller-orders", "/seller/orders"],
  ["seller-order-new", "/seller/orders/new"],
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
    await page.goto(BASE + "/s/test-shop/earbuds", { waitUntil: "load" });
    await page.waitForTimeout(500);
    await page.getByRole("button", { name: /add to cart/i }).first().click();
    await page.waitForTimeout(600);
    await check("cart-drawer");
    await page.screenshot({ path: path.join(OUT, `${w}-cart-drawer.png`) });

    // Checkout with an item: submit empty -> validation, then valid -> a real test order and the customer's order page
    await page.goto(BASE + "/checkout", { waitUntil: "load" });
    await page.getByRole("button", { name: /place order/i }).first().waitFor();
    await page.waitForTimeout(800);
    await page.getByRole("button", { name: /place order/i }).first().click();
    await page.waitForTimeout(600);
    await check("checkout-errors");
    await page.screenshot({ path: path.join(OUT, `${w}-checkout-errors.png`), fullPage: true });
    await page.fill("#co-customerName", "QA Test Customer");
    await page.fill("#co-customerPhone", "0700000000");
    await page.fill("#co-address", "12 Sample Road");
    await page.fill("#co-city", "Kandy");
    await page.selectOption("#co-district", "Kandy");
    await page.getByRole("button", { name: /place order/i }).first().click();
    await page.waitForURL(/\/orders\/[A-Za-z0-9_-]{20,}$/, { timeout: 30000 });
    await page.waitForTimeout(500);
    await check("order-placed");
    await page.screenshot({ path: path.join(OUT, `${w}-order-placed.png`), fullPage: true });
    const customerUrl = page.url();
    const ref = (await page.locator("h2.mono").first().innerText()).trim();

    // The seller's view of that order
    await page.goto(BASE + "/seller/orders", { waitUntil: "load" });
    await page.locator("a.o-ref").first().click();
    await page.waitForURL(/\/seller\/orders\/[0-9a-f-]{36}$/);
    await page.waitForTimeout(500);
    await check("seller-order");
    await page.screenshot({ path: path.join(OUT, `${w}-seller-order.png`), fullPage: true });
    await page.getByRole("button", { name: "Confirm order" }).click();
    await page.getByText("Confirmed, stock reserved").first().waitFor({ timeout: 15000 });

    // Supplier: queue, parcel and packing slip
    const sup = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
    const sp = await sup.newPage();
    sp.on("pageerror", (e) => errors.push(e.message));
    await sp.goto(BASE + "/signin", { waitUntil: "load" });
    await sp.fill("#si-email", "supplier@dev.smarttime.test");
    await sp.fill("#si-pw", "Dev-supplier-2026!");
    await sp.getByRole("button", { name: /^sign in$/i }).click();
    await sp.waitForURL(/\/supplier$/, { timeout: 30000 });
    for (const [name, url] of [["supplier-orders", "/supplier/orders?tab=to_pick"]]) {
      await sp.goto(BASE + url, { waitUntil: "load" });
      await sp.waitForTimeout(500);
      await sp.screenshot({ path: path.join(OUT, `${w}-${name}.png`), fullPage: true });
    }
    const parcel = await sp.locator("article.o-parcel", { hasText: ref }).locator("a.o-ref").first().getAttribute("href").catch(() => null);
    if (parcel) {
      for (const [name, url] of [["supplier-parcel", parcel], ["packing-slip", parcel + "/slip"]]) {
        await sp.goto(BASE + url, { waitUntil: "load" });
        await sp.waitForTimeout(500);
        const overflow = await sp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        report.push({ w, name, overflow, wide: "", errors: "" });
        await sp.screenshot({ path: path.join(OUT, `${w}-${name}.png`), fullPage: true });
      }
      // Courier booking (the sandbox test courier), its waybill, then handover and what the customer sees
      await sp.goto(BASE + parcel, { waitUntil: "load" });
      for (const btn of ["Start picking", "Mark packed"]) {
        await sp.getByRole("button", { name: btn }).click();
        await sp.getByRole("button", { name: btn }).waitFor({ state: "detached", timeout: 15000 });
      }
      await sp.selectOption("select[name=providerId]", { label: "Test courier (sandbox) (makes up a test number)" });
      await sp.getByRole("button", { name: "Book courier" }).click();
      await sp.locator("dd.mono", { hasText: /^SBX\d{10}$/ }).waitFor({ timeout: 15000 });
      for (const [name, url] of [["supplier-parcel-booked", parcel], ["waybill", parcel + "/waybill"]]) {
        await sp.goto(BASE + url, { waitUntil: "load" });
        await sp.waitForTimeout(500);
        const overflow = await sp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        report.push({ w, name, overflow, wide: "", errors: "" });
        await sp.screenshot({ path: path.join(OUT, `${w}-${name}.png`), fullPage: true });
      }
      await sp.goto(BASE + parcel, { waitUntil: "load" });
      await sp.getByRole("button", { name: "Ready for dispatch" }).click();
      await sp.getByRole("button", { name: "Handed to the courier" }).click();
      await sp.getByText("With the courier.").first().waitFor({ timeout: 15000 });
      await sp.waitForTimeout(400);
      await sp.screenshot({ path: path.join(OUT, `${w}-supplier-parcel-sent.png`), fullPage: true });
      await page.goto(customerUrl, { waitUntil: "load" });
      await page.waitForTimeout(500);
      await check("order-on-the-way");
      await page.screenshot({ path: path.join(OUT, `${w}-order-on-the-way.png`), fullPage: true });
    }
    await sup.close();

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
