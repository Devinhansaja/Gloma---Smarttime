/**
 * End-to-end test of Phase 4 in a real browser: a shopper orders from the test shop (cash on delivery) → the customer's
 * order page (no costs) → Smarttime is alerted and approves (stock reserved) → the supplier picks, packs, readies and dispatches
 * (stock taken once) → the seller adds a WhatsApp order by hand → staff see every figure and change the delivery figures.
 *   npm run test:e2e   (runs after the Phase 1 to 3 tests)
 * Own Next.js dev server on port 3200 with a fresh PGlite database (.data/e2e-db), seeded with the development test data
 * (scripts/seed-dev.ts, including its test delivery figures: Rs 350 per parcel, no charge to the customer).
 */
const { chromium } = require("playwright-core");
const { spawn, execFileSync } = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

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
    for (const [k, p] of Object.entries(pages)) await p.screenshot({ path: path.join(ROOT, ".data", `e2e4-fail-${k}.png`), fullPage: true }).catch(() => {});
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
  try {
    await waitForServer();
    const ctx = () => browser.newContext({ viewport: { width: 1280, height: 900 } });
    const shopper = await (await ctx()).newPage();
    const sel = await (await ctx()).newPage();
    const sup = await (await ctx()).newPage();
    const adm = await (await ctx()).newPage();
    Object.assign(pages, { shopper, seller: sel, supplier: sup, admin: adm });
    const errors = [];
    for (const p of [shopper, sel, sup, adm]) p.on("pageerror", (e) => errors.push(e.message));
    let customerUrl = "", ref = "", sellerOrderUrl = "";

    await step("Shopper orders the kettle from the test shop, cash on delivery", async () => {
      await shopper.goto(`${BASE}/s/test-shop/kettle`);
      await shopper.getByRole("heading", { name: "Glass Electric Kettle 1.8 L" }).waitFor({ timeout: 30000 });
      await shopper.getByRole("button", { name: "Buy now" }).click();
      await shopper.waitForURL(`${BASE}/checkout`, { timeout: 20000 });
      await shopper.getByRole("button", { name: /place order · rs 5,450/i }).waitFor({ timeout: 20000 });
      await shopper.fill("#co-customerName", "E2E Customer");
      await shopper.fill("#co-customerPhone", "077 000 0001");
      await shopper.fill("#co-address", "1 Test Lane");
      await shopper.fill("#co-city", "Kandy");
      await shopper.selectOption("#co-district", "Kandy");
      await shopper.getByRole("button", { name: /place order/i }).click();
      await shopper.waitForURL(/\/orders\/[A-Za-z0-9_-]{20,}$/, { timeout: 30000 });
      customerUrl = shopper.url();
      ref = (await shopper.locator("h2.mono").first().innerText()).trim();
      expect(/^ST-[2-9A-Z]{8}$/.test(ref), "reference " + ref);
      await shopper.getByText("Awaiting approval").first().waitFor();
      await shopper.getByText("Sold by").first().waitFor();
      expect(await shopper.getByText("Rs 5,450").count() > 0, "total not shown");
    });

    await step("Customer page has no costs, is not indexed, and the cart is empty", async () => {
      const html = await (await fetch(customerUrl)).text();
      expect(!LEAK.test(html) && !/unitCostCents|unitSmartCents|supplierCost/.test(html), "confidential field on the customer page");
      expect(/name="robots" content="noindex/.test(html), "customer page should be noindex");
      expect((await fetch(`${BASE}/orders/not-a-real-key-at-all-123456`)).status === 404, "unknown key should 404");
      const cart = await shopper.evaluate(() => Object.keys(localStorage).map((k) => localStorage.getItem(k)).join(""));
      expect(!cart.includes("kettle"), "cart should be cleared after ordering");
    });

    await step("Seller sees it awaiting approval, with Rs 800 estimated earnings, and cannot approve it", async () => {
      await signIn(sel, "seller@dev.smarttime.test", "Dev-seller-2026!");
      await sel.waitForURL(`${BASE}/seller`, { timeout: 20000 });
      await sel.goto(`${BASE}/seller/orders?tab=confirm`);
      const row = sel.locator("tr", { hasText: ref });
      await row.waitFor();
      expect((await row.innerText()).includes("Rs 800"), "estimated earnings should be Rs 5,450 − Rs 4,300 − Rs 350 = Rs 800");
      await row.getByRole("link", { name: ref }).click();
      await sel.waitForURL(/\/seller\/orders\/[0-9a-f-]{36}$/);
      sellerOrderUrl = sel.url();
      const html = await sel.content();
      expect(!/Supplier price/i.test(html), "seller must not see the supplier price");
      await sel.getByText("Waiting for Smarttime to approve this order").first().waitFor();
      expect(!(await sel.getByRole("button", { name: "Approve order" }).count()), "seller must not see an approve button");
    });

    await step("Admin gets an alert with the shop and its profit, approves (supplier ships it); stock is reserved", async () => {
      await signIn(adm, "admin@dev.smarttime.test", "Dev-admin-2026!");
      await adm.waitForURL(/\/signin\/mfa/, { timeout: 20000 });
      const secret = (await adm.locator(".s-secret").innerText()).trim();
      await adm.fill("#mfa-code", totp(secret));
      await adm.getByRole("button", { name: /turn on/i }).click();
      await adm.waitForURL((u) => !u.pathname.startsWith("/signin"), { timeout: 20000 });
      await adm.goto(`${BASE}/admin/alerts`);
      await adm.getByText(/Test Shop \(sample\) sold: profit Rs/).first().waitFor();
      await adm.goto(`${BASE}/admin/orders?tab=confirm`);
      await adm.getByRole("link", { name: ref }).click();
      expect(await adm.locator("input[value=smarttime]").first().isDisabled(), "Smarttime warehouse has no kettles, so that choice is off");
      await adm.getByRole("button", { name: "Approve order" }).click();
      await adm.getByText("Confirmed, stock reserved").first().waitFor({ timeout: 15000 });
      await sel.goto(sellerOrderUrl);
      await sel.getByText("Confirmed, stock reserved").first().waitFor({ timeout: 15000 });
      await shopper.goto(customerUrl);
      await shopper.getByText("Confirmed, stock reserved").waitFor();
    });

    await step("Supplier picks, packs, readies and dispatches it, one step at a time", async () => {
      await signIn(sup, "supplier@dev.smarttime.test", "Dev-supplier-2026!");
      await sup.waitForURL(`${BASE}/supplier`, { timeout: 20000 });
      await sup.goto(`${BASE}/supplier/orders`);
      const parcel = () => sup.locator("article.o-parcel", { hasText: ref });
      await parcel().waitFor();
      expect(!/Rs 4,1|Rs 4,3/.test(await parcel().innerText()), "queue shows a price");
      for (const [btn, tab] of [["Start picking", "picking"], ["Mark packed", "packed"], ["Ready for dispatch", "ready"]]) {
        await parcel().getByRole("button", { name: btn }).click();
        await parcel().waitFor({ state: "detached", timeout: 15000 });
        await sup.goto(`${BASE}/supplier/orders?tab=${tab}`);
        await parcel().waitFor();
      }
      // Since Phase 5 a parcel is handed over only with a courier booking (the seeded test courier, own number).
      await parcel().getByRole("link", { name: "Book courier" }).click();
      await sup.getByRole("button", { name: "Book courier" }).click();
      await sup.getByRole("button", { name: "Handed to the courier" }).click();
      await sup.getByText("With the courier.").waitFor({ timeout: 15000 });
      await sup.goto(`${BASE}/supplier/orders?tab=dispatched`);
      await parcel().getByText("Dispatched").first().waitFor();
      const slip = await sup.request.get(`${BASE}${await parcel().getByRole("link", { name: "Packing slip" }).getAttribute("href")}`);
      const s = await slip.text();
      expect(slip.ok() && s.includes(ref) && s.includes("Rs 5,450"), "packing slip");
    });

    await step("Dispatch took the stock once; the order can no longer be cancelled", async () => {
      await sup.goto(`${BASE}/supplier/inventory`);
      const html = await sup.content();
      expect((html.match(/Order dispatched/g) ?? []).length >= 1, "no dispatch movement in the stock history");
      await sel.goto(sellerOrderUrl);
      await sel.getByText("Dispatched").first().waitFor();
      expect(!(await sel.getByText("Cancel order").count()), "cancel offered after dispatch");
      await shopper.goto(customerUrl);
      await shopper.locator(".s-track li[aria-current=step]", { hasText: "On the way" }).waitFor();
    });

    await step("Seller adds a WhatsApp order by hand at a lower price; it waits for approval and admin is told of the price change", async () => {
      await sel.goto(`${BASE}/seller/orders/new`);
      await sel.locator("#mo-v-0").waitFor();
      const kettle = await sel.locator("#mo-v-0 option", { hasText: "Glass Electric Kettle" }).getAttribute("value");
      await sel.selectOption("#mo-v-0", kettle);
      await sel.fill("#mo-q-0", "2");
      await sel.fill("#mo-pr-0", "4000");
      await sel.getByText(/lowest price you can set is Rs 4,300/i).waitFor();
      await sel.fill("#mo-pr-0", "5000");
      await sel.selectOption("#mo-channel", "whatsapp");
      await sel.fill("#mo-customerName", "E2E Manual Customer");
      await sel.fill("#mo-customerPhone", "0770000002");
      await sel.fill("#mo-address", "2 Test Lane");
      await sel.fill("#mo-city", "Galle");
      await sel.selectOption("#mo-district", "Galle");
      // 2 × (5,000 − 4,300) − 350 = 1,050
      expect((await sel.locator(".o-money .total").innerText()).includes("Rs 1,050"), "live estimate should be Rs 1,050");
      await sel.getByRole("button", { name: "Create order" }).click();
      await sel.waitForURL(/\/seller\/orders\/[0-9a-f-]{36}\?created=1$/, { timeout: 30000 });
      await sel.getByText("Order created. It is waiting for Smarttime to approve it.").waitFor();
      await sel.getByText("Awaiting approval").first().waitFor();
      expect((await sel.locator(".o-money .total").innerText()).includes("Rs 1,050"), "server estimate should be Rs 1,050");
      await sel.goto(`${BASE}/seller/orders`);
      expect(await sel.locator("tbody tr").count() === 2, "seller should have 2 orders");
      await adm.goto(`${BASE}/admin/alerts`);
      await adm.getByText("Test Shop (sample) lowered the price").first().waitFor();
    });

    await step("Staff see both orders with every figure", async () => {
      await adm.goto(`${BASE}/admin/orders?tab=all`);
      await adm.getByRole("link", { name: ref }).click();
      await adm.getByText("Supplier price").first().waitFor();
      const money = await adm.locator(".o-money").innerText();
      expect(money.includes("Rs 4,100") && money.includes("Rs 200") && money.includes("Rs 1,150") && money.includes("Rs 800"), "admin figures: " + money.replace(/\s+/g, " "));
    });

    await step("Staff change the delivery figures; new orders use them", async () => {
      await adm.goto(`${BASE}/admin/couriers`);
      expect(await adm.inputValue("#dl-cost") === "350", "current courier cost should be 350");
      await adm.fill("#dl-cost", "abc");
      await adm.getByRole("button", { name: /save delivery figures/i }).click();
      await adm.getByText(/courier cost in rupees/i).first().waitFor({ timeout: 15000 });
      await adm.fill("#dl-cost", "400");
      await adm.fill("#dl-charge", "150");
      await adm.getByRole("button", { name: /save delivery figures/i }).click();
      await adm.getByText(/delivery figures saved/i).first().waitFor({ timeout: 15000 });
      await shopper.goto(`${BASE}/s/test-shop/kettle`);
      await shopper.getByRole("button", { name: "Buy now" }).click();
      await shopper.waitForURL(`${BASE}/checkout`, { timeout: 20000 });
      await shopper.getByRole("button", { name: /place order · rs 5,600/i }).waitFor({ timeout: 20000 });
    });

    await step("Admin catalogue filters; kettles added to Smarttime's warehouse; an order approved from there goes to its packing queue", async () => {
      await adm.goto(`${BASE}/admin/catalogue?stock=out`);
      await adm.getByRole("heading", { name: "Catalogue" }).waitFor();
      expect(!(await adm.locator("li.lp-card", { hasText: "Glass Electric Kettle" }).count()), "kettle is in stock, so not under 'out of stock'");
      await adm.goto(`${BASE}/admin/catalogue?q=kettle`);
      const card = adm.locator("li.lp-card", { hasText: "Glass Electric Kettle" });
      const cardText = (await card.innerText()).replace(/\s+/g, " ");
      expect(/Supplier price: Rs 4,100/i.test(cardText) && /Company price: Rs 4,300/i.test(cardText), "card prices: " + cardText);
      await card.getByText("Smarttime warehouse stock").click();
      await card.locator("input[name=qty]").fill("3");
      await card.getByRole("button", { name: "Save" }).click();
      await adm.getByText("Added 3 to the Smarttime warehouse.").waitFor({ timeout: 15000 });
      // A new shop order (the shopper's checkout is open with a kettle in it).
      await shopper.fill("#co-customerName", "E2E Warehouse Customer");
      await shopper.fill("#co-customerPhone", "077 000 0003");
      await shopper.fill("#co-address", "3 Test Lane");
      await shopper.fill("#co-city", "Kandy");
      await shopper.selectOption("#co-district", "Kandy");
      await shopper.getByRole("button", { name: /place order/i }).click();
      await shopper.waitForURL(/\/orders\/[A-Za-z0-9_-]{20,}$/, { timeout: 30000 });
      const ref3 = (await shopper.locator("h2.mono").first().innerText()).trim();
      await adm.goto(`${BASE}/admin/orders?tab=confirm`);
      await adm.getByRole("link", { name: ref3 }).click();
      const fromUs = adm.locator("input[value=smarttime]").first();
      expect(!(await fromUs.isDisabled()) && (await fromUs.isChecked()), "warehouse choice offered and chosen");
      await adm.getByRole("button", { name: "Approve order" }).click();
      await adm.getByText("Confirmed, stock reserved").first().waitFor({ timeout: 15000 });
      await adm.goto(`${BASE}/admin/warehouse`);
      await adm.locator("article.o-parcel", { hasText: ref3 }).waitFor();
      await sup.goto(`${BASE}/supplier/orders`);
      expect(!(await sup.locator("article.o-parcel", { hasText: ref3 }).count()), "supplier must not get the warehouse parcel");
    });

    await step("Admin creates a reseller account; the temporary password is shown once and must be changed", async () => {
      await adm.goto(`${BASE}/admin/users/new`);
      await adm.fill("#na-name", "E2E New Reseller"); await adm.fill("#na-email", "new-reseller@example.test"); await adm.fill("#na-phone", "0770000009");
      await adm.fill("#na-shop", "E2E New Shop"); await adm.fill("#na-handle", "e2e-new-shop");
      await adm.getByRole("button", { name: "Create account" }).click();
      const box = adm.locator(".sec-box");
      await box.waitFor({ timeout: 15000 });
      const pw = (await box.locator(".sec-box__pw").innerText()).trim();
      expect(pw.length === 16, "temporary password shown: " + pw.length);
      const fresh = await (await browser.newContext()).newPage();
      await signIn(fresh, "new-reseller@example.test", pw);
      await fresh.waitForURL(/\/change-password/, { timeout: 20000 });
      await fresh.context().close();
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
