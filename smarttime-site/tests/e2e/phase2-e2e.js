/**
 * End-to-end test of Phase 2 in a real browser: supplier sign-up → documents → admin approval →
 * product with photo → product review → warehouse and stock → CSV import → tenant isolation → admin screens.
 *   npm run test:e2e   (runs after the Phase 1 test)
 * Own Next.js dev server on port 3200 with a fresh PGlite database (.data/e2e-db) and upload folder (.data/e2e-uploads).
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
const pages = {}; // name -> page, screenshotted when a step fails
async function step(name, fn) {
  const t = Date.now();
  try { await fn(); results.push({ step: name, result: "PASS", ms: Date.now() - t }); }
  catch (e) {
    results.push({ step: name, result: "FAIL", ms: Date.now() - t, error: String(e.message).split("\n")[0].slice(0, 170) });
    for (const [k, p] of Object.entries(pages)) await p.screenshot({ path: path.join(ROOT, ".data", `e2e-fail-${k}.png`), fullPage: true }).catch(() => {});
    throw e;
  }
}
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };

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
  const photo = await sharp({ create: { width: 900, height: 900, channels: 3, background: "#3a7bd5" } }).png().toBuffer();
  const tinyPhoto = await sharp({ create: { width: 100, height: 100, channels: 3, background: "#ccc" } }).png().toBuffer();
  const pdf = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
  try {
    await waitForServer();
    const sup = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    const adm = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    Object.assign(pages, { supplier: sup, admin: adm });
    const errors = [];
    for (const p of [sup, adm]) p.on("pageerror", (e) => errors.push(e.message));
    const email = `sup-${Date.now()}@example.test`;
    let mfaSecret = "", productUrl = "";

    await step("Supplier sign-up validates and creates the account", async () => {
      await sup.goto(`${BASE}/become-a-supplier`);
      expect(sup.url().endsWith("/supplier-signup"), "redirect to /supplier-signup");
      await sup.getByRole("button", { name: /create supplier account/i }).click();
      await sup.getByText("Enter your business name.").waitFor();
      await sup.fill("#sp-biz", "E2E Traders"); await sup.selectOption("#sp-district", "Galle"); await sup.fill("#sp-addr", "5 Harbour Road, Galle");
      await sup.fill("#sp-name", "E2E Supplier"); await sup.fill("#sp-email", email); await sup.fill("#sp-phone", "0700000000"); await sup.fill("#sp-pw", "supplier pass 1");
      await sup.check("input[name=acceptTerms]");
      await sup.getByRole("button", { name: /create supplier account/i }).click();
      await sup.waitForURL(/verify-email\?sent=1/, { timeout: 20000 });
    });

    await step("Email confirmed; supplier lands in the portal, not submitted yet", async () => {
      await sup.goto(`${BASE}/dev/outbox`);
      const href = await sup.locator("article", { hasText: `to ${email}` }).first().locator("a").first().getAttribute("href");
      await sup.goto(href.replace(/^https?:\/\/[^/]+/, BASE));
      await sup.getByRole("button", { name: /confirm my email/i }).click();
      await sup.waitForURL(/verified=1/);
      await signIn(sup, email, "supplier pass 1");
      await sup.waitForURL(`${BASE}/supplier`, { timeout: 20000 });
      await sup.getByRole("heading", { name: "E2E Traders" }).waitFor();
      await sup.getByText("Not submitted").first().waitFor();
    });

    await step("Documents: wrong file type refused, PDF accepted, application submitted", async () => {
      await sup.goto(`${BASE}/supplier/verification`);
      await sup.setInputFiles("#doc-file", { name: "fake.pdf", mimeType: "application/pdf", buffer: Buffer.from("<html>not a pdf</html>") });
      await sup.getByRole("button", { name: /^upload$/i }).click();
      await sup.getByText("Upload a PDF, JPG or PNG file.").waitFor({ timeout: 15000 });
      await sup.setInputFiles("#doc-file", { name: "br-certificate.pdf", mimeType: "application/pdf", buffer: pdf });
      await sup.getByRole("button", { name: /^upload$/i }).click();
      await sup.getByRole("link", { name: "br-certificate.pdf" }).waitFor({ timeout: 15000 });
      await sup.getByRole("button", { name: /submit for review/i }).click();
      await sup.getByText("Your application is with Smarttime").waitFor({ timeout: 15000 });
    });

    await step("Supplier creates a draft with a variant and a photo; submission blocked until approved", async () => {
      await sup.goto(`${BASE}/supplier/products/new`);
      await sup.fill("#pe-name", "E2E Steel Bottle");
      await sup.selectOption("#pe-cat", { label: "Kitchen appliances" });
      await sup.fill("#pe-desc", "Double-wall steel bottle that keeps drinks cold for twelve hours.");
      await sup.fill("#v-sku-0", "E2E-BOTTLE-1"); await sup.fill("#v-opt-0", "Black"); await sup.fill("#v-cost-0", "1,450.50"); await sup.fill("#v-w-0", "420");
      await sup.getByRole("button", { name: /create draft/i }).click();
      await sup.waitForURL(/\/supplier\/products\/[0-9a-f-]{36}\?created=1/, { timeout: 20000 });
      productUrl = sup.url().split("?")[0];
      await sup.setInputFiles("#ph-files", { name: "small.png", mimeType: "image/png", buffer: tinyPhoto });
      await sup.getByRole("button", { name: /upload photos/i }).click();
      await sup.getByText("Photos must be at least 400 × 400 pixels.").waitFor({ timeout: 15000 });
      await sup.setInputFiles("#ph-files", { name: "bottle.png", mimeType: "image/png", buffer: photo });
      await sup.getByRole("button", { name: /upload photos/i }).click();
      await sup.getByText("Photos (1 of 10)").waitFor({ timeout: 20000 });
      const first = sup.locator(".p-photo img").first();
      await first.scrollIntoViewIfNeeded();
      const imgOk = await first.evaluate((i) => (i.complete ? Promise.resolve() : new Promise((r, j) => { i.onload = r; i.onerror = j; })).then(() => i.naturalWidth === 900));
      expect(imgOk, "photo should be served at 900px");
      // The page says why it cannot be sent yet, and the button stays off until it can.
      await sup.getByText("Before you can submit: supplier account approved.").waitFor({ timeout: 15000 });
      expect(await sup.getByRole("button", { name: /submit for review/i }).isDisabled(), "submit is disabled until the supplier is approved");
      expect(await sup.getByText("Rs 1,450.50").first().isVisible(), "price history shows Rs 1,450.50");
    });

    await step("Admin sets up two-step and approves the supplier", async () => {
      await signIn(adm, "admin@dev.smarttime.test", "Dev-admin-2026!");
      await adm.waitForURL(/\/signin\/mfa/, { timeout: 20000 });
      mfaSecret = (await adm.locator(".s-secret").innerText()).trim();
      await adm.fill("#mfa-code", totp(mfaSecret));
      await adm.getByRole("button", { name: /turn on/i }).click();
      await adm.waitForURL(`${BASE}/admin`, { timeout: 20000 });
      await adm.getByRole("link", { name: /suppliers to review/i }).click();
      await adm.getByRole("link", { name: "E2E Traders" }).click();
      await adm.getByRole("link", { name: "br-certificate.pdf" }).waitFor();
      await adm.getByRole("button", { name: /ask for changes/i }).click();
      await adm.getByText("Give a reason").first().waitFor({ timeout: 15000 });
      await adm.getByRole("button", { name: /approve supplier/i }).click();
      await adm.locator(".p-pill", { hasText: "approved" }).first().waitFor({ timeout: 15000 });
      await adm.getByRole("button", { name: /suspend/i }).waitFor(); // next possible decision
    });

    await step("Supplier submits the product; admin approves it", async () => {
      await sup.goto(productUrl);
      await sup.getByText("Ready: press Submit for review").waitFor();
      await sup.getByRole("button", { name: /submit for review/i }).click();
      await sup.getByText("Waiting for Smarttime's review.").waitFor({ timeout: 15000 });
      await adm.goto(`${BASE}/admin/products`);
      await adm.getByRole("link", { name: "E2E Steel Bottle" }).click();
      await adm.getByText("E2E-BOTTLE-1").first().waitFor();
      // The preview shows the product as shoppers will see it; approving needs the company price.
      await adm.getByRole("heading", { name: "Preview on smarttime.lk" }).waitFor();
      await adm.getByRole("button", { name: /approve with these prices/i }).click();
      await adm.getByText(/Enter the company price/).first().waitFor({ timeout: 15000 });
      await adm.locator("input[id^=sm-]").fill("1,400");
      await adm.getByRole("button", { name: /approve with these prices/i }).click();
      await adm.getByText(/below the supplier/).first().waitFor({ timeout: 15000 });
      await adm.locator("input[id^=sm-]").fill("1,650.50");
      await adm.getByRole("button", { name: /approve with these prices/i }).click();
      await adm.getByText("Not waiting for review.").waitFor({ timeout: 15000 });
      await sup.reload();
      await sup.locator(".p-pill", { hasText: "approved" }).first().waitFor();
    });

    await step("Warehouse and stock: add, refuse going below zero, record removal", async () => {
      await sup.goto(`${BASE}/supplier/inventory`);
      await sup.fill("#wh-code", "gal-1"); await sup.fill("#wh-name", "Galle store");
      await sup.getByRole("button", { name: /add warehouse/i }).click();
      await sup.getByText("GAL-1").first().waitFor({ timeout: 15000 });
      await sup.selectOption("#adj-r", "receipt"); await sup.fill("#adj-q", "12");
      await sup.getByRole("button", { name: /save change/i }).click();
      await sup.getByText("On hand now: 12").waitFor({ timeout: 15000 });
      await sup.selectOption("#adj-dir", "remove"); await sup.fill("#adj-q", "20"); await sup.selectOption("#adj-r", "damage"); await sup.fill("#adj-n", "Dropped");
      await sup.getByRole("button", { name: /save change/i }).click();
      await sup.getByText("Not enough stock").first().waitFor({ timeout: 15000 });
      await sup.selectOption("#adj-dir", "remove"); await sup.fill("#adj-q", "2"); await sup.selectOption("#adj-r", "damage"); await sup.fill("#adj-n", "Dropped");
      await sup.getByRole("button", { name: /save change/i }).click();
      await sup.getByText("On hand now: 10").waitFor({ timeout: 15000 });
    });

    await step("CSV import: errors listed with row numbers, then a valid file imported", async () => {
      await sup.goto(`${BASE}/supplier/products/import`);
      const bad = "product_name,sku,cost_price,warehouse_code,opening_stock\nMug,MUG-1,12.345,,\nMug,MUG-1,100,,\nCup,CUP-1,100,NOPE,4\n";
      await sup.setInputFiles("#csv-file", { name: "bad.csv", mimeType: "text/csv", buffer: Buffer.from(bad) });
      await sup.getByRole("button", { name: /check and import/i }).click();
      await sup.getByText("Nothing was imported").waitFor({ timeout: 15000 });
      expect(await sup.locator(".p-table tbody tr").count() >= 3, "three row errors listed");
      const good = "product_name,category,description,sku,option,cost_price,weight_grams,warehouse_code,opening_stock\n"
        + "Cotton Tote Bag,fashion,Plain cotton tote bag for daily shopping,TOTE-NAT,Natural,650,150,GAL-1,30\n"
        + "Cotton Tote Bag,,,TOTE-BLK,Black,650,150,GAL-1,20\n";
      await sup.setInputFiles("#csv-file", { name: "good.csv", mimeType: "text/csv", buffer: Buffer.from(good) });
      await sup.getByRole("button", { name: /check and import/i }).click();
      await sup.getByText("Imported 1 product with 2 variants").waitFor({ timeout: 15000 });
      await sup.goto(`${BASE}/supplier/products?status=draft`);
      await sup.getByRole("link", { name: "Cotton Tote Bag" }).waitFor();
    });

    await step("Another supplier cannot open this supplier's product or documents", async () => {
      const other = await (await browser.newContext()).newPage();
      await signIn(other, "supplier@dev.smarttime.test", "Dev-supplier-2026!");
      await other.waitForURL(`${BASE}/supplier`, { timeout: 20000 });
      const r = await other.goto(productUrl);
      expect(r.status() === 404, `expected 404, got ${r.status()}`);
      await adm.goto(`${BASE}/admin/suppliers`);
      await adm.getByRole("link", { name: "E2E Traders" }).click();
      const docHref = await adm.getByRole("link", { name: "br-certificate.pdf" }).getAttribute("href");
      const d = await other.request.get(`${BASE}${docHref}`);
      expect(d.status() === 403, `document should be 403 for another supplier, got ${d.status()}`);
      const anon = await fetch(`${BASE}${docHref}`);
      expect(anon.status === 401, `document should be 401 signed out, got ${anon.status}`);
      await other.context().close();
    });

    await step("Admin screens: categories, users, sellers, audit log", async () => {
      await adm.goto(`${BASE}/admin/categories`);
      await adm.fill("#n-new", "Garden"); await adm.fill("#s-new", "garden");
      await adm.getByRole("button", { name: /add category/i }).click();
      await adm.getByText("/garden").waitFor({ timeout: 15000 });
      await adm.fill("#n-new", "Garden again"); await adm.fill("#s-new", "garden");
      await adm.getByRole("button", { name: /add category/i }).click();
      await adm.getByText("Another category already uses that web address.").first().waitFor({ timeout: 15000 });
      await adm.goto(`${BASE}/admin/users?q=${encodeURIComponent(email)}`);
      await adm.getByText(email).waitFor();
      await adm.goto(`${BASE}/admin/sellers`);
      await adm.getByText("/s/test-shop").waitFor();
      await adm.goto(`${BASE}/admin/audit-logs?action=product.`);
      await adm.getByText("product.approved").first().waitFor();
      expect(!(await adm.getByText("auth.signin").count()), "filter should hide other events");
    });

    await step("Seller cannot open admin review pages", async () => {
      const seller = await (await browser.newContext()).newPage();
      await signIn(seller, "seller@dev.smarttime.test", "Dev-seller-2026!");
      await seller.waitForURL(`${BASE}/seller`, { timeout: 20000 });
      await seller.goto(`${BASE}/admin/products`);
      expect(new URL(seller.url()).pathname === "/seller", seller.url());
      await seller.context().close();
    });

    await step("No uncaught page errors", async () => expect(errors.length === 0, errors.join(" | ")));

    // Optional visual pass: E2E_SHOTS=1 saves desktop and phone screenshots of every portal page
    // (with the data created above) to docs/screenshots/portal, and reports horizontal overflow.
    if (process.env.E2E_SHOTS) {
      const out = path.join(__dirname, "..", "..", "docs", "screenshots", "portal");
      fs.mkdirSync(out, { recursive: true });
      const productPath = new URL(productUrl).pathname;
      const shots = [
        [sup, "supplier", "/supplier"], [sup, "supplier-verification", "/supplier/verification"],
        [sup, "supplier-products", "/supplier/products"], [sup, "supplier-product", productPath],
        [sup, "supplier-new-product", "/supplier/products/new"], [sup, "supplier-import", "/supplier/products/import"],
        [sup, "supplier-inventory", "/supplier/inventory"],
        [adm, "admin", "/admin"], [adm, "admin-suppliers", "/admin/suppliers?status=all"], [adm, "admin-products", "/admin/products?status=all"],
        [adm, "admin-categories", "/admin/categories"], [adm, "admin-users", "/admin/users"],
        [adm, "admin-sellers", "/admin/sellers"], [adm, "admin-audit", "/admin/audit-logs"],
      ];
      const overflow = [];
      for (const [w, h] of [[1440, 900], [390, 844]]) {
        for (const [p, name, url] of shots) {
          await p.setViewportSize({ width: w, height: h });
          await p.goto(BASE + url, { waitUntil: "load" });
          await p.waitForTimeout(300);
          const o = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          if (o > 0) overflow.push(`${w}-${name}: ${o}px`);
          await p.screenshot({ path: path.join(out, `${w}-${name}.png`), fullPage: true });
        }
      }
      console.log(overflow.length ? `Horizontal overflow: ${overflow.join(", ")}` : "No horizontal overflow.");
    }
  } catch {
    failed = true;
  } finally {
    await browser.close();
    if (process.platform === "win32") { try { execFileSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" }); } catch {} } else server.kill();
    console.table(results);
    process.exit(failed || results.some((r) => r.result === "FAIL") ? 1 : 0);
  }
})();
