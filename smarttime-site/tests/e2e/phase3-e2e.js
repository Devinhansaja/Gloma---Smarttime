/**
 * End-to-end test of Phase 3 in a real browser: catalogue and storefront from the database (no supplier cost or
 * Smart Price for shoppers) → seller Discover → add a product with a checked price → edit the listing → shop
 * settings, logo and links → storefront → remove → admin pricing rules.
 *   npm run test:e2e   (runs after the Phase 1 and Phase 2 tests)
 * Own Next.js dev server on port 3200 with a fresh PGlite database (.data/e2e-db) and upload folder (.data/e2e-uploads),
 * seeded with the development test data (scripts/seed-dev.ts).
 */
const { chromium } = require("playwright-core");
const { spawn, execFileSync } = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const ROOT = path.join(__dirname, "..", "..");
const PORT = 3200;
const BASE = `http://localhost:${PORT}`;
const BROWSER = process.env.BROWSER_PATH || "C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe";
const env = { ...process.env, DATABASE_URL: "pglite:.data/e2e-db", STORAGE_DIR: ".data/e2e-uploads", NEXT_PUBLIC_SITE_URL: BASE, NEXT_DIST_DIR: ".next-e2e" };

function totp(secretB32, t = Date.now()) {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0, val = 0; const out = [];
  for (const c of secretB32.replace(/\s/g, "")) { val = ((val << 5) | A.indexOf(c)) & 0xffff; bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(Math.floor(t / 30000)));
  const h = crypto.createHmac("sha1", Buffer.from(out)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  return ((h.readUInt32BE(o) & 0x7fffffff) % 1e6).toString().padStart(6, "0");
}

const results = [];
const pages = {};
async function step(name, fn) {
  const t = Date.now();
  try { await fn(); results.push({ step: name, result: "PASS", ms: Date.now() - t }); }
  catch (e) {
    results.push({ step: name, result: "FAIL", ms: Date.now() - t, error: String(e.message).split("\n")[0].slice(0, 170) });
    for (const [k, p] of Object.entries(pages)) await p.screenshot({ path: path.join(ROOT, ".data", `e2e3-fail-${k}.png`), fullPage: true }).catch(() => {});
    throw e;
  }
}
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };
/** Any trace of confidential figures in what a shopper's browser receives (HTML and the React payload). */
const LEAK = /\\?"(smart|smartCents|costCents|cost|profitCents)\\?"\s*:/;

async function waitForServer() {
  for (let i = 0; i < 120; i++) { try { if ((await fetch(`${BASE}/signin`)).ok) return; } catch {} await new Promise((r) => setTimeout(r, 1000)); }
  throw new Error("Server did not start");
}
async function signIn(page, email, password) {
  await page.goto(`${BASE}/signin`);
  await page.fill("#si-email", email); await page.fill("#si-pw", password);
  await page.getByRole("button", { name: /^sign in$/i }).click();
}

(async () => {
  for (const d of ["e2e-db", "e2e-uploads"]) fs.rmSync(path.join(ROOT, ".data", d), { recursive: true, force: true });
  execFileSync(process.execPath, [path.join(ROOT, "node_modules", "tsx", "dist", "cli.mjs"), "scripts/seed-dev.ts"], { cwd: ROOT, env, stdio: "inherit" });
  const server = spawn(process.execPath, [path.join(ROOT, "node_modules", "next", "dist", "bin", "next"), "dev", "-p", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
  const browser = await chromium.launch({ executablePath: BROWSER, headless: true });
  let failed = false;
  const logo = await sharp({ create: { width: 600, height: 600, channels: 3, background: "#c0392b" } }).png().toBuffer();
  try {
    await waitForServer();
    const shopper = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    const sel = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    const adm = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    Object.assign(pages, { shopper, seller: sel, admin: adm });
    const errors = [];
    for (const p of [shopper, sel, adm]) p.on("pageerror", (e) => errors.push(e.message));

    await step("Catalogue is read from the database and shows no cost or Smart Price", async () => {
      await shopper.goto(`${BASE}/shop`);
      await shopper.getByText("Retro Desk Fan").first().waitFor({ timeout: 30000 });
      expect(!(await shopper.getByText(/smart price/i).count()), "Smart Price text visible to a shopper");
      const html = await (await fetch(`${BASE}/shop`)).text();
      expect(!LEAK.test(html), "confidential field in /shop payload: " + html.match(LEAK)?.[0]);
      expect(!(await shopper.getByRole("group", { name: "View prices as" }).count()), "seller toggle shown to a shopper");
    });

    await step("Product page and photo copies work", async () => {
      await shopper.goto(`${BASE}/shop/table-fan`);
      await shopper.getByRole("heading", { name: "Retro Desk Fan" }).waitFor();
      expect(await shopper.getByText("Rs 4,950").first().isVisible(), "RRP not shown");
      const html = await (await fetch(`${BASE}/shop/table-fan`)).text();
      expect(!LEAK.test(html), "confidential field in product payload");
      expect(html.includes('property="og:title"'), "Open Graph tags missing");
      const src = await shopper.locator(".s-frame img").first().getAttribute("src");
      const r = await fetch(new URL(src, BASE));
      expect(r.ok && r.headers.get("content-type") === "image/webp", `photo ${src}: ${r.status} ${r.headers.get("content-type")}`);
      expect((await fetch(`${BASE}/shop/no-such-product`)).status === 404, "unknown product should 404");
    });

    await step("Test seller's storefront lists its 8 picks", async () => {
      await shopper.goto(`${BASE}/s/test-shop`);
      await shopper.getByRole("heading", { name: "Test Shop (sample)" }).waitFor();
      expect(await shopper.locator(".pc2").count() === 8, "expected 8 products, got " + (await shopper.locator(".pc2").count()));
      expect(!LEAK.test(await (await fetch(`${BASE}/s/test-shop`)).text()), "confidential field in storefront payload");
      expect((await fetch(`${BASE}/s/no-such-shop`)).status === 404, "unknown shop should 404");
    });

    await step("Reseller sees every product with its company price, and a price below it is refused", async () => {
      await signIn(sel, "seller@dev.smarttime.test", "Dev-seller-2026!");
      await sel.waitForURL(`${BASE}/seller`, { timeout: 20000 });
      await sel.goto(`${BASE}/seller/products`);
      expect(await sel.locator(".lp-card").count() === 39, "all 39 products should be listed");
      await sel.goto(`${BASE}/seller/products?q=desk+fan`);
      const row = sel.locator(".lp-card", { hasText: "Retro Desk Fan" });
      await row.waitFor();
      expect(await row.locator(".lp-card__img img").count() === 1, "product photo shown");
      expect((await row.locator(".lp-pill--smart").innerText()).trim() === "Company price: Rs 3,900.00", "company price Rs 3,900 not shown");
      expect((await row.locator(".lp-pill--profit").innerText()).trim() === "Profit: Rs 1,050.00", "profit = selling 4,950 − company 3,900");
      expect((await row.locator(".lp-card__facts").innerText()).includes("Rs 4,950.00"), "selling price shown");
      await row.getByRole("button", { name: /add retro desk fan to your shop/i }).click();
      const dlg = sel.getByRole("dialog", { name: /add retro desk fan/i });
      await dlg.locator("input[id^=lp-]").fill("3800");
      await dlg.getByRole("button", { name: /add to my shop/i }).click();
      await dlg.getByText(/lowest price you can set is Rs 3,900/i).first().waitFor({ timeout: 15000 });
    });

    await step("Seller adds it at Rs 4,500 and it appears in My shop and the storefront", async () => {
      const dlg = sel.getByRole("dialog", { name: /add retro desk fan/i });
      await dlg.locator("input[id^=lp-]").fill("4500");
      await dlg.getByRole("button", { name: /add to my shop/i }).click();
      const card = sel.locator(".lp-card", { hasText: "Retro Desk Fan" });
      await card.getByText("In your shop").waitFor({ timeout: 15000 });
      await card.getByText("Share and promote").click();
      expect((await card.locator(".lp-share input").inputValue()).endsWith("/s/test-shop/table-fan"), "share link points at the reseller's shop");
      await card.getByRole("link", { name: "WhatsApp" }).waitFor();
      await card.getByRole("link", { name: /facebook/i }).waitFor();
      await sel.goto(`${BASE}/seller/products?tab=mine`);
      const item = sel.locator(".lp-item", { hasText: "Retro Desk Fan" });
      await item.getByText("Showing in your shop").waitFor();
      await shopper.goto(`${BASE}/s/test-shop`);
      expect(await shopper.locator(".pc2").count() === 9, "storefront should show 9 products");
      await shopper.goto(`${BASE}/s/test-shop/table-fan`);
      await shopper.getByText("Rs 4,500").first().waitFor();
      await shopper.getByText("Sold by Test Shop (sample)").waitFor();
    });

    await step("Seller edits the title and features it", async () => {
      const item = sel.locator(".lp-item", { hasText: "Retro Desk Fan" });
      await item.getByRole("button", { name: /edit retro desk fan/i }).click();
      const dlg = sel.getByRole("dialog", { name: /edit retro desk fan/i });
      await dlg.locator("input[name=title]").fill("Retro Desk Fan, Cool Breeze");
      await dlg.locator("input[name=featured]").check();
      await dlg.getByRole("button", { name: /^save$/i }).click();
      await sel.locator(".lp-item", { hasText: "Cool Breeze" }).getByText("Featured").waitFor({ timeout: 15000 });
      await shopper.goto(`${BASE}/s/test-shop`);
      await shopper.locator("section[aria-labelledby=sf-feat]").getByText("Retro Desk Fan, Cool Breeze").waitFor();
    });

    await step("Share tools give a product link for the seller's shop", async () => {
      const item = sel.locator(".lp-item", { hasText: "Cool Breeze" });
      const wa = await item.locator("a[href^='https://wa.me/']").first().getAttribute("href");
      expect(decodeURIComponent(wa).includes("/s/test-shop/table-fan"), "WhatsApp link: " + wa);
      const dl = await item.locator("a[href*='download=1']").first().getAttribute("href");
      const r = await sel.request.get(new URL(dl, BASE).toString());
      expect(r.ok() && /attachment/.test(r.headers()["content-disposition"] ?? ""), "photo download " + r.status());
    });

    await step("Shop settings validate links, save, and show on the storefront", async () => {
      await sel.goto(`${BASE}/seller/shop`);
      await sel.fill("#sh-name", "Test Shop (sample)");
      await sel.fill("#sh-desc", "Fans, kettles and gifts. Test data.");
      await sel.fill("#sh-wa", "0771234567");
      await sel.fill("#sh-fb", "https://evil.example/facebook.com");
      await sel.getByRole("button", { name: /save shop details/i }).click();
      await sel.getByText("Paste the full Facebook link, starting with https://facebook.com/").waitFor({ timeout: 15000 });
      await sel.fill("#sh-fb", "https://www.facebook.com/testshop");
      await sel.fill("#sh-ret", "Unused items within 7 days. Test data.");
      await sel.getByRole("button", { name: /save shop details/i }).click();
      await sel.getByText("Saved. Your shop page is updated.").waitFor({ timeout: 15000 });
      await shopper.goto(`${BASE}/s/test-shop`);
      await shopper.getByText("Fans, kettles and gifts. Test data.").waitFor();
      expect(await shopper.locator("a[href='https://wa.me/94771234567']").count() === 1, "WhatsApp contact missing");
      expect(await shopper.locator("a[href='https://www.facebook.com/testshop']").count() === 1, "Facebook link missing");
      await shopper.getByText("Unused items within 7 days. Test data.").waitFor();
    });

    await step("Seller uploads a logo and the storefront serves it", async () => {
      await sel.setInputFiles("#img-logo", { name: "logo.png", mimeType: "image/png", buffer: logo });
      await sel.getByRole("button", { name: /upload logo/i }).click();
      await sel.getByRole("button", { name: /remove logo/i }).waitFor({ timeout: 20000 });
      await shopper.goto(`${BASE}/s/test-shop`);
      const src = await shopper.locator("img.sf-logo").getAttribute("src");
      const r = await fetch(new URL(src, BASE));
      expect(r.ok && r.headers.get("content-type") === "image/webp", "logo " + r.status);
    });

    await step("Removing a product takes it off the storefront", async () => {
      await sel.goto(`${BASE}/seller/products?tab=mine`);
      sel.once("dialog", (d) => d.accept());
      await sel.getByRole("button", { name: /remove retro desk fan from your shop/i }).click();
      await sel.locator(".lp-item", { hasText: "Cool Breeze" }).waitFor({ state: "detached", timeout: 15000 });
      expect((await fetch(`${BASE}/s/test-shop/table-fan`)).status === 404, "removed product still reachable in the shop");
      await shopper.goto(`${BASE}/s/test-shop`);
      expect(await shopper.locator(".pc2").count() === 8, "storefront should be back to 8 products");
    });

    await step("Admin changes the company price; the reseller sees it", async () => {
      await signIn(adm, "admin@dev.smarttime.test", "Dev-admin-2026!");
      await adm.waitForURL(/\/signin\/mfa/, { timeout: 20000 });
      const secret = (await adm.locator(".s-secret").innerText()).trim();
      await adm.fill("#mfa-code", totp(secret));
      await adm.getByRole("button", { name: /turn on/i }).click();
      await adm.waitForURL((u) => !u.pathname.startsWith("/signin"), { timeout: 20000 });
      await adm.goto(`${BASE}/admin/products?status=approved`);
      await adm.getByRole("link", { name: "Retro Desk Fan" }).click();
      await adm.getByRole("heading", { name: "Preview on smarttime.lk" }).waitFor();
      const prices = adm.locator("section", { has: adm.getByRole("heading", { name: "Prices" }) });
      expect(await prices.locator("input[id^=sm-]").inputValue() === "3900", "current company price 3900");
      await prices.locator("input[id^=sm-]").fill("4000");
      await prices.getByRole("button", { name: /save prices/i }).click();
      await adm.getByText(/prices saved/i).first().waitFor({ timeout: 15000 });
      await sel.goto(`${BASE}/seller/products?q=desk+fan`);
      expect((await sel.locator(".lp-card", { hasText: "Retro Desk Fan" }).locator(".lp-pill--smart").innerText()).trim() === "Company price: Rs 4,000.00", "company price should now be Rs 4,000");
      await sel.goto(`${BASE}/shop`);
      await sel.getByRole("group", { name: "View prices as" }).waitFor();
    });

    await step("No page errors", async () => { expect(errors.length === 0, errors.join(" | ")); });
  } catch { failed = true; }
  finally {
    await browser.close();
    if (process.platform === "win32") { try { execFileSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" }); } catch {} } else server.kill();
    console.table(results);
    process.exit(failed || results.some((r) => r.result === "FAIL") ? 1 : 0);
  }
})();
